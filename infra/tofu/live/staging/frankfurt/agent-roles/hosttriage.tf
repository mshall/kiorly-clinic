# W539 (TEST deploy `release` failures, 25 Dec 2026): ONE fixed, read-only, parameter-checked SSM document that T-09 `kiorly-test-host-triage` may run on the one TEST host.
# Public-safe: no secrets, no account id, no host id (the host is pinned in the private role policy). It writes nothing, pulls nothing, prunes nothing, stops nothing.
# Views: disk (free space, docker usage, biggest directories), dockerlog (daemon error lines), deployout (error lines of the last deploy commands), kernel (disk and OOM lines),
# images (repository:tag and size, no digests), releases (release ids and image tags, never other keys). Every view masks 12-digit runs and cuts lines. Parameters are checked by allowedPattern.
# `patch-reconcile` (second document, no parameters) is the ONLY write: it replaces the host copy of `kx-pg-reconcile.sh` (workspace PR 624, an `if` instead of a trailing `[ -n ] &&`) after a backup copy, only when
# the current file hash is the known old one (8a861330ad67f01b), `bash -n` passes on the new text, and it never touches a database, a volume, a secret or any other file. Idempotent.
# A cleanup document, if one is ever needed, is a separate reviewed change (disk runbook only: unused images and old logs, never a named volume, never the database).

locals {
  triage_read_script = <<-SH
    #!/bin/bash
    set -u
    M() { sed -E 's/[0-9]{12}/<A>/g' | cut -c1-260; }
    case "{{view}}" in
      disk) df -Pk / | awk 'NR==2{printf "root size_gib=%.2f used_gib=%.2f free_gib=%.2f use=%s\n",$2/1048576,$3/1048576,$4/1048576,$5}'; df -Pi / | awk 'NR==2{print "inodes use="$5}'; docker system df 2>&1 | M; du -xsh /var/lib/docker/overlay2 /var/lib/docker/containers /var/lib/docker/volumes /var/lib/docker/image /var/lib/containerd /var/log /var/lib/amazon/ssm /opt/kx /var/cache /home /tmp /root 2>/dev/null | M; du -xh --max-depth=1 / 2>/dev/null | sort -rh | head -12 | M;;
      dockerlog) journalctl -u docker --since "{{minutes}} minutes ago" --no-pager 2>&1 | grep -iE 'error|no space|fail|denied|unauthorized|timeout|toomany|exceed' | M | tail -40;;
      deployout) for f in $(find /var/lib/amazon/ssm -path '*orchestration*' \( -name stderr -o -name stdout \) -size +0 -mmin -"{{minutes}}" -printf '%T@ %p\n' 2>/dev/null | sort -rn | head -14 | cut -d' ' -f2); do n=$(grep -ciE 'no space|error|denied|unauthorized|toomany|failed|timeout|exceed|unhealthy|rollback|refus' "$f"); echo "== $(stat -c %y "$f" | cut -c1-19) $(echo "$f" | awk -F/ '{print $(NF-1)"/"$NF}') bytes=$(stat -c %s "$f") hits=$n"; [ "$n" -gt 0 ] && grep -iE 'no space|error|denied|unauthorized|toomany|failed|timeout|exceed|unhealthy|rollback|refus' "$f" | M | tail -6; done | head -170;;
      deploytail) for f in $(find /var/lib/amazon/ssm -path '*orchestration*/deploy/stderr' -size +0 -mmin -"{{minutes}}" -printf '%T@ %p\n' 2>/dev/null | sort -rn | head -3 | cut -d' ' -f2); do echo "== $(stat -c %y "$f" | cut -c1-19) bytes=$(stat -c %s "$f")"; grep -vE 'Pulling fs layer|Waiting|Downloading|Extracting|Download complete|Pull complete|Verifying Checksum|Already exists|Pulling +$|Pulled +$' "$f" | M | tail -45; done;;
      kxlog) journalctl --since "{{minutes}} minutes ago" --no-pager 2>&1 | grep -iE 'kx-|compose|no space|unhealthy|rollback|deploy' | grep -v 'Container failed to exit' | M | tail -60;;
      kernel) journalctl -k --since "{{minutes}} minutes ago" --no-pager 2>&1 | grep -iE 'no space|ext4|xfs|oom|out of memory|i/o error|read-only' | M | tail -30;;
      images) docker image ls | awk 'NR>1{print $1":"$2" "$NF}' | sed -E 's/[0-9]{12}/<A>/g' | head -60;;
      releases) for d in /opt/kx/releases/*/; do echo "$(basename "$d") id=$(cat "$d"RELEASE_ID 2>/dev/null || echo none)"; grep -E '^[A-Z0-9_]+_TAG=' "$d"release.env 2>/dev/null | M; done | head -80;;
      *) echo "unknown view"; exit 2;;
    esac
  SH
}

resource "aws_ssm_document" "host_triage_read" {
  name            = "kiorly-test-host-triage-read"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-09" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W539 TEST host triage: fixed read-only views (disk, docker daemon errors, deploy command error lines, kernel disk lines, image sizes, release tags)."
    parameters = {
      view    = { type = "String", description = "disk | dockerlog | deployout | deploytail | kxlog | kernel | images | releases", allowedPattern = "^(disk|dockerlog|deployout|deploytail|kxlog|kernel|images|releases)$", default = "disk" }
      minutes = { type = "String", description = "look-back window in minutes", allowedPattern = "^[0-9]{1,4}$", default = "240" }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "readOnly"
      inputs = { runCommand = split("\n", trimspace(local.triage_read_script)) }
    }]
  })
}

locals {
  patch_reconcile_script = <<-SH
    #!/bin/bash
    set -eu
    F=/usr/local/lib/kx/kx-pg-reconcile.sh
    OLD=8a861330ad67f01b
    NEW=023648177e433df6
    echo 'IyEvdXNyL2Jpbi9lbnYgYmFzaAojIElkZW1wb3RlbnRseSBjcmVhdGVzIG9uZSByb2xlICsgb25lIGRhdGFiYXNlIHBlciBwcm9kdWN0IChzZXBhcmF0ZSBkYXRhYmFzZSBwZXIgcHJvZHVjdCwgZWFjaCByb2xlIG93bnMgb25seSBpdHMgb3duIGRhdGFiYXNlKQojIGFuZCAocmUpc2V0cyB0aGUgcGFzc3dvcmQgZnJvbSB0aGUgc2VjcmV0IHN0b3JlLiBSdW5zIG9uIGV2ZXJ5IGRlcGxveSBhZnRlciBwb3N0Z3JlcyBpcyBoZWFsdGh5LgouIC91c3IvbG9jYWwvbGliL2t4L2t4LWxpYi5zaApbICIkS1hfREJfTU9ERSIgPSAiaG9zdCIgXSB8fCBleGl0IDAKcGc9IiQoa3hfc2VjcmV0X2dldCBwb3N0Z3JlcykiOyBjPSJreC0ke0tYX0VOVn0tcG9zdGdyZXMtMSIKZm9yIGRiIGluICRLWF9EQVRBQkFTRVM7IGRvCiAgcHc9IiQoanEgLXIgLS1hcmcgayAiJHtkYn1fcGFzc3dvcmQiICcuWyRrXScgPDw8IiRwZyIpIgogIGRvY2tlciBleGVjIC1pICIkYyIgcHNxbCAtVSBwb3N0Z3JlcyAtdiBPTl9FUlJPUl9TVE9QPTEgLXYgcHc9IiRwdyIgPDxTUUwKU0VMRUNUIGZvcm1hdCgnQ1JFQVRFIFJPTEUgJUkgTE9HSU4nLCAnJGRiJykgV0hFUkUgTk9UIEVYSVNUUyAoU0VMRUNUIDEgRlJPTSBwZ19yb2xlcyBXSEVSRSByb2xuYW1lPSckZGInKVxnZXhlYwpBTFRFUiBST0xFICIkZGIiIFBBU1NXT1JEIDoncHcnOwpTRUxFQ1QgZm9ybWF0KCdDUkVBVEUgREFUQUJBU0UgJUkgT1dORVIgJUknLCAnJGRiJywgJyRkYicpIFdIRVJFIE5PVCBFWElTVFMgKFNFTEVDVCAxIEZST00gcGdfZGF0YWJhc2UgV0hFUkUgZGF0bmFtZT0nJGRiJylcZ2V4ZWMKUkVWT0tFIEFMTCBPTiBEQVRBQkFTRSAiJGRiIiBGUk9NIFBVQkxJQzsKU1FMCiAgIyBLaW9ybHkgUmFkaW9sb2d5IC8gRGVudGFsIHJ1biB0ZW5hbnQgcXVlcmllcyBhcyBhIE5PTE9HSU4gcm93LWxldmVsLXNlY3VyaXR5IHJvbGUgKHJtX2FwcCAvIGtkX2FwcCkgdGhhdCB0aGVpciBmaXJzdCBtaWdyYXRpb24gd291bGQgb3RoZXJ3aXNlCiAgIyBoYXZlIHRvIGNyZWF0ZSAodGhlIHByb2R1Y3QgbG9naW4gcm9sZSBoYXMgbm8gQ1JFQVRFUk9MRSkuIENyZWF0ZSBpdCBoZXJlIGFuZCBtYWtlIHRoZSBwcm9kdWN0IHJvbGUgYSBtZW1iZXIgc28gYHNldCBsb2NhbCByb2xlYCB3b3Jrcy4KICBjYXNlICIkZGIiIGluIHJhZGlvbG9neSkgYXBwPXJtX2FwcDs7IGRlbnRhbCkgYXBwPWtkX2FwcDs7ICopIGFwcD0iIjs7IGVzYWMKICAjIGBpZmAsIG5vdCBgWyAtbiAiJGFwcCIgXSAmJiAuLi5gOiB0aGUgJiYgZm9ybSBsZWF2ZXMgc3RhdHVzIDEgYXMgdGhlIGxhc3QgY29tbWFuZCBvZiB0aGUgbG9vcCBmb3IgYW55IGRhdGFiYXNlIHdpdGhvdXQgYW4gYXBwIHJvbGUsIHNvIHRoZSBzY3JpcHQgKGFuZCB0aGUgd2hvbGUKICAjIGRlcGxveSB1bmRlciBzZXQgLWUpIGZhaWxlZCB3aGVuZXZlciBzdWNoIGEgZGF0YWJhc2UgY2FtZSBsYXN0IGluIEtYX0RBVEFCQVNFUyAoVEVTVCBkZXBsb3lzIGZhaWxlZCB0aGlzIHdheSBhZnRlciBga2lvcmx5X3Byb3ZpZGVyYCB3YXMgYXBwZW5kZWQsIDI1IERlYyAyMDI2LCBXNTM5KS4KICBpZiBbIC1uICIkYXBwIiBdOyB0aGVuCiAgICBkb2NrZXIgZXhlYyAtaSAiJGMiIHBzcWwgLVUgcG9zdGdyZXMgLXYgT05fRVJST1JfU1RPUD0xIDw8U1FMClNFTEVDVCBmb3JtYXQoJ0NSRUFURSBST0xFICVJIE5PTE9HSU4nLCAnJGFwcCcpIFdIRVJFIE5PVCBFWElTVFMgKFNFTEVDVCAxIEZST00gcGdfcm9sZXMgV0hFUkUgcm9sbmFtZT0nJGFwcCcpXGdleGVjCkdSQU5UICIkYXBwIiBUTyAiJGRiIjsKU1FMCiAgZmkKZG9uZQo=' | base64 -d > "$F.w539new"
    got_new="$(sha256sum "$F.w539new" | cut -c1-16)"
    [ "$got_new" = "$NEW" ] || { rm -f "$F.w539new"; echo "refused: payload hash $got_new is not $NEW"; exit 3; }
    cur="$(sha256sum "$F" | cut -c1-16)"
    if [ "$cur" = "$NEW" ]; then rm -f "$F.w539new"; echo "already patched ($cur)"; exit 0; fi
    [ "$cur" = "$OLD" ] || { rm -f "$F.w539new"; echo "refused: current hash $cur is not the known old $OLD"; exit 4; }
    bash -n "$F.w539new" || { rm -f "$F.w539new"; echo "refused: new text fails bash -n"; exit 5; }
    cp -p "$F" "$F.bak-w539"
    cat "$F.w539new" > "$F"
    rm -f "$F.w539new"
    echo "patched: $(sha256sum "$F" | cut -c1-16) (backup $F.bak-w539)"
    ls -l "$F" | awk '{print $1, $3, $4}'
  SH
}

resource "aws_ssm_document" "host_triage_patch_reconcile" {
  name            = "kiorly-test-host-triage-patch-reconcile"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-09" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W539 TEST: replace the host kx-pg-reconcile.sh with the fixed text (hash-checked, backup first, idempotent)."
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "patchReconcile"
      inputs = { runCommand = split("\n", trimspace(local.patch_reconcile_script)) }
    }]
  })
}

# `clean` (third document, no parameters): the disk runbook only. Unused containers, unused images (running containers keep theirs; rollback images are re-pullable from the
# registry), build cache, journal above 200 MB, apt cache. It never runs `docker volume` anything, never touches /var/lib/docker/volumes, the database container or any file under /opt/kx.
locals {
  triage_clean_script = <<-SH
    #!/bin/bash
    set -u
    F() { df -Pk / | awk 'NR==2{printf "%.2f GiB free (%s used)\n",$4/1048576,$5}'; }
    echo "before: $(F)"
    docker container prune -f >/dev/null 2>&1 || true
    docker image prune -af 2>&1 | tail -1 | cut -c1-120
    docker builder prune -af 2>&1 | tail -1 | cut -c1-120
    journalctl --vacuum-size=200M 2>&1 | tail -1 | cut -c1-120
    apt-get clean >/dev/null 2>&1 || true
    echo "after: $(F)"
    docker ps | awk 'NR>1{n++} END{print "running containers: " n}'
  SH
}

resource "aws_ssm_document" "host_triage_clean" {
  name            = "kiorly-test-host-triage-clean"
  document_type   = "Command"
  document_format = "JSON"
  tags            = { Purpose = "T-09" }
  content = jsonencode({
    schemaVersion = "2.2"
    description   = "W539 TEST host disk runbook: prune unused containers, images, build cache, old journal, apt cache. Never volumes, never database."
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "cleanRunbook"
      inputs = { runCommand = split("\n", trimspace(local.triage_clean_script)) }
    }]
  })
}
