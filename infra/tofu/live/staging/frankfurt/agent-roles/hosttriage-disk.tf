# W563 (TEST root disk, 26 Dec 2026): two more fixed documents under the existing T-09 prefix `kiorly-test-host-triage-*` (no role or policy change), plus a read-only monitor
# and an alert path, all additive.
# Public-safe: no account id, no host id, no secret. Scripts avoid double braces (SSM treats them as parameters) and the HCL interpolation and directive openers.
#
# diskwatch  READ ONLY. Free GiB and use percent of /, level (ok at or above warnGiB, warn below it, critical below critGiB), docker usage, which images a safe clean would protect and
#            remove, and whether the host is busy. Exit 1 only on critical, so a scheduled run fails visibly when the disk is nearly full.
# safe-clean mode=dry|apply|auto. Unlike `kiorly-test-host-triage-clean` it NEVER runs `docker image prune -a`: it removes UNUSED images one by one with `docker image rm` (no force), and
#            protects (1) every image a container uses, (2) every tag named in any retained release record under /opt/kx/releases (current and previous: the rollback targets),
#            (3) every image whose tag ends with `-provider-migrate` (the hash-pinned tool image of the T-11 documents), (4) base images (caddy, postgres, clamav).
#            It refuses (exit 3, nothing removed) while the host is busy: any other SSM command touched its orchestration folder in the last 10 minutes, or a deploy, compose or
#            pull process runs. It never touches volumes, databases, backups, /opt/kx or any file; it vacuums the journal to 200M and cleans the apt cache like `clean`.
#            mode=auto does nothing when free space is at or above warnGiB (so a scheduled run is a no-op on a healthy disk).
locals {
  diskwatch_script = <<-SH
    #!/bin/bash
    set -u
    WARN="{{warnGiB}}"; CRIT="{{critGiB}}"
    free_kb=$(df -Pk / | awk 'NR==2{print $4}'); size_kb=$(df -Pk / | awk 'NR==2{print $2}'); use=$(df -Pk / | awk 'NR==2{print $5}')
    free=$(awk -v k="$free_kb" 'BEGIN{printf "%.2f", k/1048576}'); size=$(awk -v k="$size_kb" 'BEGIN{printf "%.2f", k/1048576}')
    level=ok
    awk -v f="$free" -v w="$WARN" 'BEGIN{exit !(f+0 < w+0)}' && level=warn
    awk -v f="$free" -v c="$CRIT" 'BEGIN{exit !(f+0 < c+0)}' && level=critical
    echo "level=$level free_gib=$free size_gib=$size use=$use warn_gib=$WARN crit_gib=$CRIT"
    df -Pi / | awk 'NR==2{print "inodes use="$5}'
    df -Pk | awk 'NR>1 && $1 ~ /^\/dev\//{printf "mount %s size_gib=%.2f free_gib=%.2f use=%s\n",$6,$2/1048576,$4/1048576,$5}'
    docker system df 2>&1 | sed -E 's/[0-9]{12}/<A>/g' | cut -c1-120
    du -xsh /var/lib/containerd /var/log /tmp /var/cache 2>/dev/null | sed -E 's/[0-9]{12}/<A>/g'
    self=$(readlink -f "$0" 2>/dev/null | sed -n 's#.*/orchestration/\([^/]*\)/.*#\1#p')
    others=$(find /var/lib/amazon/ssm -path '*/document/orchestration/*' -type d -mmin -10 2>/dev/null | sed -n 's#.*/orchestration/\([^/]*\).*#\1#p' | sort -u | grep -v "^$self$" | grep -c .)
    procs=$(pgrep -fc 'kx-deploy|docker compose|docker-compose|docker pull|docker-pull' 2>/dev/null || true)
    echo "busy_ssm_commands_10min=$others deploy_processes=$${procs:-0}"
    [ "$level" = critical ] && exit 1
    exit 0
  SH
}

resource "aws_ssm_document" "host_triage_diskwatch" {
  name            = "kiorly-test-host-triage-diskwatch"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-09" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W563 TEST host disk monitor: read-only free space level, docker usage, busy state. Exit 1 only when critical."
    parameters = {
      warnGiB = { type = "String", description = "free GiB below which the level is warn", allowedPattern = "^[0-9]{1,2}$", default = "10" }
      critGiB = { type = "String", description = "free GiB below which the level is critical", allowedPattern = "^[0-9]{1,2}$", default = "6" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "diskwatch"
      inputs = { runCommand = split("\n", trimspace(local.diskwatch_script)) }
    }]
  })
}

locals {
  safeclean_script = <<-SH
    #!/bin/bash
    set -u
    MODE="{{mode}}"; WARN="{{warnGiB}}"
    FREE() { df -Pk / | awk 'NR==2{printf "%.2f", $4/1048576}'; }
    before=$(FREE)
    echo "mode=$MODE free_gib_before=$before warn_gib=$WARN"
    if [ "$MODE" = auto ] && awk -v f="$before" -v w="$WARN" 'BEGIN{exit !(f+0 >= w+0)}'; then echo "healthy: nothing to do"; exit 0; fi
    self=$(readlink -f "$0" 2>/dev/null | sed -n 's#.*/orchestration/\([^/]*\)/.*#\1#p')
    others=$(find /var/lib/amazon/ssm -path '*/document/orchestration/*' -type d -mmin -10 2>/dev/null | sed -n 's#.*/orchestration/\([^/]*\).*#\1#p' | sort -u | grep -v "^$self$" | grep -c .)
    procs=$(pgrep -fc 'kx-deploy|docker compose|docker-compose|docker pull|docker-pull' 2>/dev/null || true)
    busy=no; [ "$others" != 0 ] && busy=yes; [ "$${procs:-0}" != 0 ] && busy=yes
    echo "busy=$busy other_ssm_commands_10min=$others deploy_processes=$${procs:-0}"
    P=$(mktemp); C=$(mktemp); trap 'rm -f "$P" "$C"' EXIT
    docker container ls -a | awk 'NR>1{print $2}' > "$P"
    for f in /opt/kx/releases/*/release.env; do [ -f "$f" ] && grep -E '^[A-Z0-9_]+_TAG=' "$f" | cut -d= -f2; done | sort -u > "$C"
    echo "retained release tags: $(grep -c . "$C")"
    n=0; skipped=0; removed=0
    newfmt=no; docker image ls | head -1 | grep -q '^IMAGE' && newfmt=yes
    docker image ls | awk 'NR>1' | while read -r a b c d e f; do
      if [ "$newfmt" = yes ]; then
        ref="$a"; id="$b"; used=no
        for t in $c $d $e $f; do [ "$t" = U ] && used=yes; done
      else
        ref="$a:$b"; id="$c"; used=no
      fi
      tag=$(echo "$ref" | sed 's/.*://'); repo=$(echo "$ref" | sed 's/:[^:]*$//')
      why=""
      [ "$used" = yes ] && why=in-use
      grep -qxF "$ref" "$P" && why=in-use
      grep -qxF "$id" "$P" && why=in-use
      [ -z "$why" ] && grep -qxF "$tag" "$C" && why=release-tag
      [ -z "$why" ] && case "$tag" in *-provider-migrate) why=pinned-tool-image;; esac
      [ -z "$why" ] && case "$repo" in caddy|postgres|clamav/*) why=base-image;; esac
      short=$(echo "$ref" | sed -E 's#.*/##')
      if [ -n "$why" ]; then echo "keep $short ($why)"; continue; fi
      if [ "$MODE" = dry ] || [ "$busy" = yes ]; then echo "candidate $short"; continue; fi
      if docker image rm "$ref" >/dev/null 2>&1; then echo "removed $short"; else echo "kept $short (docker refused)"; fi
    done
    if [ "$MODE" != dry ] && [ "$busy" = no ]; then
      docker image prune -f >/dev/null 2>&1 || true
      journalctl --vacuum-size=200M 2>&1 | tail -1 | cut -c1-120
      apt-get clean >/dev/null 2>&1 || true
    fi
    after=$(FREE)
    echo "free_gib_after=$after"
    if [ "$MODE" != dry ] && [ "$busy" = yes ]; then echo "deferred: host busy, nothing removed"; [ "$MODE" = auto ] && exit 0; exit 3; fi
    exit 0
  SH
}

resource "aws_ssm_document" "host_triage_safe_clean" {
  name            = "kiorly-test-host-triage-safe-clean"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-09" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W563 TEST host safe clean: removes only unused, unprotected images one by one (never prune -a, never volumes, never rollback or tool images), refuses while the host is busy."
    parameters = {
      mode    = { type = "String", description = "dry | apply | auto (auto acts only below warnGiB)", allowedPattern = "^(dry|apply|auto)$", default = "dry" }
      warnGiB = { type = "String", description = "free GiB below which auto acts", allowedPattern = "^[0-9]{1,2}$", default = "10" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "safeClean"
      inputs = { runCommand = split("\n", trimspace(local.safeclean_script)) }
    }]
  })
}

# Scheduled runs through State Manager (the SSM service runs them; no role is involved). Targeted by the host tag the release workflow already uses.
resource "aws_ssm_association" "host_diskwatch" {
  association_name    = "kiorly-test-host-diskwatch"
  name                = aws_ssm_document.host_triage_diskwatch.name
  schedule_expression = "rate(6 hours)"
  targets {
    key    = "tag:KxEnv"
    values = ["test"]
  }
}

resource "aws_ssm_association" "host_safe_clean_auto" {
  association_name    = "kiorly-test-host-safe-clean-auto"
  name                = aws_ssm_document.host_triage_safe_clean.name
  schedule_expression = "rate(12 hours)"
  parameters          = { mode = "auto", warnGiB = "10" }
  targets {
    key    = "tag:KxEnv"
    values = ["test"]
  }
}

# Alert path: a failed diskwatch run (critical) publishes to the EXISTING TEST alerts topic, which already has the confirmed approved recipient. The topic policy keeps the default
# statement and adds ONE statement: events.amazonaws.com may publish only for this one rule. No new subscription, so no confirmation mail.
data "aws_sns_topic" "test_alerts" {
  name = "kx-test-alerts"
}

resource "aws_cloudwatch_event_rule" "diskwatch_failed" {
  name        = "kiorly-test-host-diskwatch-failed"
  description = "W563: the TEST host disk monitor failed (free space critical) or timed out"
  event_pattern = jsonencode({
    source        = ["aws.ssm"]
    "detail-type" = ["EC2 Command Invocation Status-change Notification"]
    detail = {
      "document-name" = [aws_ssm_document.host_triage_diskwatch.name]
      status          = ["Failed", "TimedOut"]
    }
  })
  tags = { Purpose = "W563" }
}

resource "aws_cloudwatch_event_target" "diskwatch_failed" {
  rule      = aws_cloudwatch_event_rule.diskwatch_failed.name
  target_id = "test-alerts"
  arn       = data.aws_sns_topic.test_alerts.arn
  input_transformer {
    input_paths    = { doc = "$.detail.document-name", status = "$.detail.status", when = "$.time" }
    input_template = "\"KIORLY TEST HOST DISK: <doc> run <status> at <when>. Free space is below the critical level; run the safe-clean document in dry mode, then apply when the host is quiet.\""
  }
}

resource "aws_sns_topic_policy" "test_alerts_events" {
  arn = data.aws_sns_topic.test_alerts.arn
  policy = jsonencode({
    Version = "2008-10-17"
    Statement = [
      {
        Sid       = "__default_statement_ID"
        Effect    = "Allow"
        Principal = { AWS = "*" }
        Action = [
          "SNS:GetTopicAttributes", "SNS:SetTopicAttributes", "SNS:AddPermission", "SNS:RemovePermission",
          "SNS:DeleteTopic", "SNS:Subscribe", "SNS:ListSubscriptionsByTopic", "SNS:Publish",
        ]
        Resource  = data.aws_sns_topic.test_alerts.arn
        Condition = { StringEquals = { "AWS:SourceOwner" = var.aws_account_id } }
      },
      {
        Sid       = "DiskwatchRuleMayPublish"
        Effect    = "Allow"
        Principal = { Service = "events.amazonaws.com" }
        Action    = "SNS:Publish"
        Resource  = data.aws_sns_topic.test_alerts.arn
        Condition = { ArnEquals = { "aws:SourceArn" = aws_cloudwatch_event_rule.diskwatch_failed.arn } }
      },
    ]
  })
}
