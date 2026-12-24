# Trust pinning for the private artifact read role (D-N). Plan only, mocked provider: no AWS call, no credentials.
mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "990597228737" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}" }
  }
}

variables {
  aws_account_id = "990597228737"
}

run "same_repo_pull_request_is_pinned_to_workflow_files" {
  command = plan

  assert {
    condition     = contains(output.read_trust_subjects, "repo:mshall/kiorly-dental:pull_request") && contains(output.read_trust_subjects, "repo:mshall/kiorly-dental:ref:refs/heads/main")
    error_message = "named repo must be trusted on main and on its own pull_request"
  }
  assert {
    condition     = alltrue([for s in output.read_trust_subjects : can(regex("^repo:mshall/kiorly-(clinic|dental|pharmacy|marketplace):", s))])
    error_message = "only the four named repositories may appear in the trust, no wildcard owner or repo"
  }
  assert {
    condition     = length(output.read_trust_workflow_refs) > 0 && alltrue([for r in output.read_trust_workflow_refs : can(regex("^mshall/kiorly-(clinic|dental|pharmacy|marketplace)/\\.github/workflows/[a-z-]+\\.yml@refs/(heads/main|pull/\\*/merge)$", r))])
    error_message = "job_workflow_ref must name the repo, a workflow file and main or a pull merge ref"
  }
}

run "default_has_no_fork_or_unnamed_subject" {
  command = plan

  assert {
    condition     = !anytrue([for s in output.read_trust_subjects : can(regex("fork|\\*", s))])
    error_message = "no wildcard subject (fork pull requests receive no OIDC token from GitHub and are never named here)"
  }
}

run "disabled_means_main_only" {
  command = plan
  variables {
    allow_same_repo_pull_request = false
  }

  assert {
    condition     = !anytrue([for s in output.read_trust_subjects : endswith(s, ":pull_request")]) && !anytrue([for r in output.read_trust_workflow_refs : can(regex("refs/pull/", r))])
    error_message = "with the switch off there is no pull_request subject and no pull merge ref"
  }
}

run "wrong_account_is_refused" {
  command = plan
  variables {
    aws_account_id = "000000000000" # dummy: any id other than the TEST account must be refused
  }
  expect_failures = [var.aws_account_id]
}
