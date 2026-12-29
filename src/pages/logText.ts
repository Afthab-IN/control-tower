const TEXT: Record<string, string> = {
  'workspace.created': 'created the workspace',
  'workspace.reset': 'reset the demo data for',
  'evidence.created': 'added evidence',
  'evidence.refreshed': 'refreshed evidence',
  'evidence.deleted': 'deleted evidence',
  'file.attached': 'attached a file to',
  'file.removed': 'removed a file from',
  'test.recorded': 'recorded a test on',
  'control.edited': 'edited control',
  'risk.created': 'created risk',
  'risk.updated': 'updated risk',
  'request.created': 'raised request',
  'request.responded': 'responded to',
  'request.accepted': 'accepted',
  'request.returned': 'returned',
  'comment.added': 'commented on',
};

export function describeAction(action: string): string {
  return TEXT[action] ?? action;
}
