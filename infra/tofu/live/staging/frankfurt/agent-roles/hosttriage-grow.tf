# W587 (26 Dec 2026): grow the TEST host root partition and file system after the EBS volume was enlarged, ONE fixed document under the existing T-09 prefix
# `kiorly-test-host-triage-*` (no role change for T-09). Public-safe: no account id, no host id, no secret. Scripts avoid double braces and the HCL interpolation openers.
#
# grow-root mode=dry|apply  dry prints device, partition, file system and sizes and changes nothing. apply runs `growpart` on the root partition only (never creates, deletes or
#            moves a partition) and then the file system grow of the mounted root (xfs_growfs or resize2fs, online). It stops (exit 2, nothing changed) when the file system is not
#            xfs or ext4, when the disk is not larger than the partition, or, for apply, when another SSM command ran in the last 10 minutes or a deploy, compose or pull process
#            runs. Prints df before and after.
locals {
  grow_root_script = <<-SH
    #!/bin/bash
    set -u
    MODE="{{mode}}"
    src=$(findmnt -no SOURCE /); fst=$(findmnt -no FSTYPE /)
    disk="/dev/$(lsblk -no PKNAME "$src" 2>/dev/null | head -1)"; part=$(echo "$src" | sed -E 's#.*[a-z]([0-9]+)$#\1#')
    dsz=$(lsblk -bndo SIZE "$disk" 2>/dev/null); psz=$(lsblk -bndo SIZE "$src" 2>/dev/null)
    ngi() { awk -v b="$1" 'BEGIN{printf "%.2f", b/1073741824}'; }
    echo "root_source_kind=$(echo "$src" | sed -E 's#[0-9]+#N#g') fstype=$fst disk_gib=$(ngi "$dsz") partition_gib=$(ngi "$psz") mode=$MODE"
    echo "df_before: $(df -Pk / | awk 'NR==2{printf "size_gib=%.2f used_gib=%.2f free_gib=%.2f use=%s", $2/1048576,$3/1048576,$4/1048576,$5}')"
    parts=$(lsblk -nro TYPE "$disk" | grep -c '^part')
    self=$(readlink -f "$0" 2>/dev/null | sed -n 's#.*/orchestration/\([^/]*\)/.*#\1#p')
    others=$(find /var/lib/amazon/ssm -path '*/document/orchestration/*' -type d -mmin -10 2>/dev/null | sed -n 's#.*/orchestration/\([^/]*\).*#\1#p' | sort -u | grep -v "^$self$" | grep -c .)
    procs=$(pgrep -fc 'kx-deploy|docker compose|docker-compose|docker pull|docker-pull' 2>/dev/null || true)
    echo "partitions_on_disk=$parts busy_ssm_commands_10min=$others deploy_processes=$${procs:-0} growpart=$(command -v growpart >/dev/null && echo yes || echo no)"
    stop() { echo "STOPPED: $1"; exit 2; }
    [ -b "$disk" ] || stop "root disk not found"
    case "$fst" in xfs|ext4) ;; *) stop "file system $fst not supported" ;; esac
    [ "$dsz" -gt "$psz" ] || stop "disk is not larger than the partition (nothing to grow)"
    command -v growpart >/dev/null || stop "growpart missing"
    if [ "$MODE" = dry ]; then echo "DRY: would run growpart on partition $part of the root disk, then grow the $fst file system online"; exit 0; fi
    [ "$others" -eq 0 ] || stop "another SSM command ran in the last 10 minutes"
    [ "$${procs:-0}" -eq 0 ] || stop "a deploy, compose or pull process runs"
    growpart "$disk" "$part" 2>&1 | sed -E 's/[0-9]{12}/<A>/g'
    if [ "$fst" = xfs ]; then xfs_growfs / 2>&1 | tail -2; else resize2fs "$src" 2>&1 | tail -2; fi
    echo "df_after: $(df -Pk / | awk 'NR==2{printf "size_gib=%.2f used_gib=%.2f free_gib=%.2f use=%s", $2/1048576,$3/1048576,$4/1048576,$5}')"
    echo "partition_gib_after=$(ngi "$(lsblk -bndo SIZE "$src")")"
    exit 0
  SH
}

resource "aws_ssm_document" "host_triage_grow_root" {
  name            = "kiorly-test-host-triage-grow-root"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-09" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W587 TEST host: grow the root partition and file system online after the EBS volume was enlarged. dry changes nothing; apply stops while the host is busy."
    parameters = {
      mode = { type = "String", description = "dry prints facts only; apply grows the root partition and file system", allowedPattern = "^(dry|apply)$", default = "dry" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "growroot"
      inputs = { runCommand = split("\n", trimspace(local.grow_root_script)) }
    }]
  })
}
