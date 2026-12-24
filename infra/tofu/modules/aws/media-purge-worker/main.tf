# Media purge worker (reg-ps-b06-1, AH-PS-B06). Dedicated, isolated execution role that holds the ONLY two CloudFront actions the purge needs,
# resource-scoped to explicit distribution tenants and conditioned on tenant tags. The product runtime holds none of these: it can only send a
# message to the job queue (output producer_policy_json). Design: _docs/architecture-hardening/AH-PS-B06_MEDIA_PURGE_DESIGN_2026-12-25.md.
# Plan/validate only. Apply is a founder action through the reviewed plan/apply process; nothing here is applied.

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}
data "aws_partition" "current" {}

locals {
  account   = data.aws_caller_identity.current.account_id
  region    = data.aws_region.current.region
  partition = data.aws_partition.current.partition

  tenant_arns = [for t in var.distribution_tenant_ids : "arn:${local.partition}:cloudfront::${local.account}:distribution-tenant/${t}"]

  worker_policy = {
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "TenantInvalidationOnly"
        Effect   = "Allow"
        Action   = ["cloudfront:CreateInvalidationForDistributionTenant", "cloudfront:GetInvalidationForDistributionTenant"]
        Resource = local.tenant_arns
        Condition = {
          StringEquals = {
            "aws:ResourceTag/${var.purge_tag_key}"       = var.purge_tag_value
            "aws:ResourceTag/${var.environment_tag_key}" = var.environment
          }
        }
      },
      {
        Sid      = "JobQueue"
        Effect   = "Allow"
        Action   = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes", "sqs:ChangeMessageVisibility"]
        Resource = aws_sqs_queue.jobs.arn
      },
      {
        Sid      = "JobTable"
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:Query"]
        Resource = [aws_dynamodb_table.jobs.arn, "${aws_dynamodb_table.jobs.arn}/index/*"]
      },
      {
        Sid      = "OwnLogs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.worker.arn}:*"
      },
    ]
  }

  producer_policy = {
    Version = "2012-10-17"
    Statement = [{
      Sid      = "EnqueuePurgeJobsOnly"
      Effect   = "Allow"
      Action   = ["sqs:SendMessage"]
      Resource = aws_sqs_queue.jobs.arn
    }]
  }
}

resource "aws_sqs_queue" "dlq" {
  name                      = "${var.name}-jobs-dlq"
  message_retention_seconds = 1209600
  sqs_managed_sse_enabled   = true
  tags                      = var.tags
}

resource "aws_sqs_queue" "jobs" {
  name                       = "${var.name}-jobs"
  visibility_timeout_seconds = var.queue_visibility_timeout_seconds
  message_retention_seconds  = 1209600
  sqs_managed_sse_enabled    = true
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq.arn
    maxReceiveCount     = var.max_receive_count
  })
  tags = var.tags
}

resource "aws_dynamodb_table" "jobs" {
  name         = "${var.name}-jobs"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"

  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "dueState"
    type = "S"
  }
  attribute {
    name = "nextRunAt"
    type = "N"
  }

  global_secondary_index {
    name            = "due"
    projection_type = "ALL"

    key_schema {
      attribute_name = "dueState"
      key_type       = "HASH"
    }
    key_schema {
      attribute_name = "nextRunAt"
      key_type       = "RANGE"
    }
  }

  point_in_time_recovery {
    enabled = true
  }
  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }
  server_side_encryption {
    enabled = true
  }
  deletion_protection_enabled = true
  tags                        = var.tags
}

resource "aws_cloudwatch_log_group" "worker" {
  name              = "/kiorly/media-purge/${var.name}"
  retention_in_days = var.log_retention_days
  tags              = var.tags
}

resource "aws_iam_role" "worker" {
  name = "${var.name}-worker"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
      Condition = { StringEquals = { "aws:SourceAccount" = local.account } }
    }]
  })
  tags = var.tags
}

resource "aws_iam_role_policy" "worker" {
  name   = "${var.name}-worker"
  role   = aws_iam_role.worker.id
  policy = jsonencode(local.worker_policy)
}

resource "aws_lambda_function" "worker" {
  count            = var.enable_worker ? 1 : 0
  function_name    = "${var.name}-worker"
  role             = aws_iam_role.worker.arn
  runtime          = "nodejs22.x"
  handler          = "index.handler"
  filename         = var.worker_package_path
  source_code_hash = filebase64sha256(var.worker_package_path)
  timeout          = 60
  memory_size      = 256

  environment {
    variables = merge(var.worker_environment, {
      PURGE_JOB_TABLE = aws_dynamodb_table.jobs.name
    })
  }

  logging_config {
    log_format = "JSON"
    log_group  = aws_cloudwatch_log_group.worker.name
  }
  tags = var.tags

  lifecycle {
    precondition {
      condition     = var.worker_package_path != null
      error_message = "worker_package_path is required when enable_worker is true."
    }
  }
}

resource "aws_lambda_event_source_mapping" "jobs" {
  count            = var.enable_worker ? 1 : 0
  event_source_arn = aws_sqs_queue.jobs.arn
  function_name    = aws_lambda_function.worker[0].arn
  batch_size       = 5
}

resource "aws_cloudwatch_metric_alarm" "dlq_not_empty" {
  alarm_name          = "${var.name}-dlq-not-empty"
  alarm_description   = "A media purge job could not be completed. The asset stays revoked; an operator must review the dead letter queue."
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = aws_sqs_queue.dlq.name }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = var.alarm_topic_arn == null ? [] : [var.alarm_topic_arn]
  tags                = var.tags
}

resource "aws_cloudwatch_metric_alarm" "oldest_message_age" {
  alarm_name          = "${var.name}-oldest-message-age"
  alarm_description   = "Purge jobs are waiting longer than 5 minutes: withdrawn media may stay cached."
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateAgeOfOldestMessage"
  dimensions          = { QueueName = aws_sqs_queue.jobs.name }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 2
  threshold           = 300
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = var.alarm_topic_arn == null ? [] : [var.alarm_topic_arn]
  tags                = var.tags
}

resource "aws_cloudwatch_metric_alarm" "worker_errors" {
  count               = var.enable_worker ? 1 : 0
  alarm_name          = "${var.name}-worker-errors"
  alarm_description   = "The purge worker is failing."
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = aws_lambda_function.worker[0].function_name }
  statistic           = "Sum"
  period              = 60
  evaluation_periods  = 3
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = var.alarm_topic_arn == null ? [] : [var.alarm_topic_arn]
  tags                = var.tags
}
