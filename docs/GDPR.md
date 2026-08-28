# GDPR Self-Service Data Export and Deletion

This document describes the GDPR-compliant self-service data export and deletion features available to registered contributors.

## Overview

Contributors can export their personal data and request account deletion through self-service API endpoints that require authentication. All operations are logged for audit purposes.

## Endpoints

### GET /api/register/export

**Description**: Export all personal data associated with the authenticated user's account.

**Authentication**: Required (nextauth session)

**Response**: JSON file download containing:
- Registration details (GitHub username, Stellar address, verification status)
- Account creation/update timestamps
- Recent audit log entries (up to 50)

**Example**:
```bash
curl -X GET https://trustbridge.example.com/api/register/export \
  -H "Cookie: [session cookie]"
```

**Use Case**: GDPR Article 15 - Right of Access

### POST /api/register/delete

**Description**: Request account deletion and anonymization.

**Authentication**: Required (nextauth session)

**Request Body**:
```json
{
  "confirmed": true
}
```

**Safety Mechanism**: Deletion requires explicit `confirmed: true` to prevent accidental deletion.

**What happens**:
1. Account is anonymized (GitHub username and Stellar address replaced with `[DELETED-{timestamp}]`)
2. Verification status reset to false
3. GitHubId removed to prevent reuse
4. Deletion is recorded in audit log with timestamp
5. User receives confirmation response

**Response** (on success):
```json
{
  "success": true,
  "message": "Your account has been anonymized. Your data deletion is complete.",
  "anonymizedAt": "2026-08-28T14:00:00Z"
}
```

**Use Case**: GDPR Article 17 - Right to be Forgotten

## Important Notes

### Audit Logging

All exports and deletions are recorded in the audit log:
- `GDPR_DATA_EXPORT` - When user exports data
- `GDPR_ACCOUNT_DELETION` - When user deletes account

These logs are **retained for security and compliance purposes** and are not deleted when an account is anonymized. This is necessary to:
- Detect fraud
- Respond to disputes
- Maintain legal records
- Audit access patterns

### Data Anonymization vs. Deletion

The delete endpoint implements **anonymization** rather than full deletion:
- Personal identifiers are replaced with opaque tokens
- Audit trail is preserved
- Account can no longer be logged into
- Address cannot be reused in the same wave

This approach balances GDPR compliance with operational security needs.

### Address Reuse Prevention

After deletion, the Stellar address used by the deleted account cannot be immediately registered again by another user in the same wave. This prevents:
- Payout fraud (registering a deleted address under a different GitHub account)
- Contributor confusion

## Testing GDPR Features

### Local Testing

```bash
# Test export
curl -X GET http://localhost:3000/api/register/export \
  -H "Cookie: [your-session-cookie]"

# Test deletion (requires confirmation)
curl -X POST http://localhost:3000/api/register/delete \
  -H "Content-Type: application/json" \
  -H "Cookie: [your-session-cookie]" \
  -d '{"confirmed": true}'
```

### Verification

After deletion, verify:
1. Account can no longer be logged into
2. Audit log shows deletion event
3. Previous address cannot be re-registered by same wave

## Compliance

These features implement:
- **GDPR Article 15** - Right of Access (data export)
- **GDPR Article 17** - Right to be Forgotten (account deletion)
- **GDPR Article 12** - Transparent communication
- **GDPR Article 5(1)(e)** - Storage limitation (audit logs)

## Future Enhancements

- [ ] Add UI for account deletion in settings/profile
- [ ] Add UI for data export in settings/profile
- [ ] Implement async download for large datasets
- [ ] Add deletion scheduling (e.g., "delete after 30 days")
- [ ] Implement batch DSR (Data Subject Request) processing
