# CloudTrail attribution queries for agent sessions (W63)

Every agent session appears in CloudTrail as `arn:aws:sts::<account>:assumed-role/agent-<id>-<tier>/<agent>-<task>`. Read-only queries; they change nothing. Placeholders in angle brackets. `lookup-events` works only in the regions that allow it (see private findings for the account); use the trail's S3/Athena or CloudTrail Lake for history older than 90 days.

## A. Who assumed which agent role (the session start)
```
aws cloudtrail lookup-events --region us-east-1 --lookup-attributes AttributeKey=EventName,AttributeValue=AssumeRoleWithWebIdentity --max-results 50 \
  --query "Events[].CloudTrailEvent" --output text
aws cloudtrail lookup-events --region us-east-1 --lookup-attributes AttributeKey=EventName,AttributeValue=AssumeRole --max-results 50 --query "Events[].CloudTrailEvent" --output text
```
Check `requestParameters.roleSessionName` (`<agent>-<task>`), `requestParameters.tags` (`agent`), and `sourceIPAddress` / `userIdentity.sessionContext` for the human or OIDC subject (`repo:...:ref:refs/heads/<agent>/...`).

## B. Everything one agent did (Athena over the trail)
```sql
SELECT eventtime, eventsource, eventname, errorcode, sourceipaddress, useridentity.arn AS who
FROM cloudtrail_logs
WHERE useridentity.arn LIKE '%:assumed-role/agent-cursor-%/cursor-%'
  AND eventtime > '2026-12-24T00:00:00Z'
ORDER BY eventtime;
```
Replace `cursor` with `claude` or `deepseek`. One task: `... LIKE '%/cursor-<task>'`.

## C. Any write by any agent (should be rare and match a claimed task)
```sql
SELECT useridentity.arn AS who, eventsource, eventname, count(*) AS n
FROM cloudtrail_logs
WHERE useridentity.arn LIKE '%:assumed-role/agent-%'
  AND readonly = 'false'
  AND eventname NOT IN ('AssumeRole','AssumeRoleWithWebIdentity','TagSession')
GROUP BY 1,2,3 ORDER BY n DESC;
```
Every row must map to a task in the claims table; unmatched rows go to the coordinator as a CONFLICT/BLOCKER (no finding details in public repos).

## D. Boundary hits and probing (denied calls)
```sql
SELECT eventtime, useridentity.arn AS who, eventsource, eventname, errorcode
FROM cloudtrail_logs
WHERE useridentity.arn LIKE '%:assumed-role/agent-%' AND errorcode IN ('AccessDenied','Client.UnauthorizedOperation')
ORDER BY eventtime DESC LIMIT 200;
```
A burst of denied IAM, Organizations, KMS or CloudTrail calls from one session is a signal to end the session and review.

## E. Persistent-key tripwires (should return nothing)
```sql
SELECT eventtime, useridentity.arn AS who, eventname FROM cloudtrail_logs
WHERE eventname IN ('CreateAccessKey','CreateUser','CreateLoginProfile','UpdateAccessKey','AttachUserPolicy','PutUserPolicy')
  AND eventtime > '2026-12-24T00:00:00Z';
```
Run from the management side or the account's trail. Any row after the migration is investigated by a human the same day.

## F. Calls by any principal that is not an agent role or a named human role
```sql
SELECT useridentity.type, useridentity.arn, count(*) FROM cloudtrail_logs
WHERE eventtime > '2026-12-24T00:00:00Z' AND useridentity.arn NOT LIKE '%:assumed-role/agent-%'
GROUP BY 1,2 ORDER BY 3 DESC;
```
Compare with the known list (CI roles, SSO roles, AWS service roles); anything with `type = IAMUser` is a persistent key still in use.

## Cadence
After the module is applied: run A and C weekly (coordinator), D and F after any incident, E daily until the persistent keys are deleted. No polling loop; one scheduled review, results as a mailbox FYI without account ids, IPs or key ids (those stay in `_private-findings/`).
