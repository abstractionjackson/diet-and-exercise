/**
 * A section that owns no log of its own. It reads every other log's digest,
 * so it gains a row the moment a log is added to the registry and needs no
 * maintenance here.
 */
export const statusSection = {
  id: 'status',
  label: 'Status',
  route: 'status',
  logs: [],
  view: 'status',
};
