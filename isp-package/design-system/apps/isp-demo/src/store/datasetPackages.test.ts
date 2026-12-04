import { describe, expect, it } from 'vitest';
import { addMembersToPackage, createDatasetPackage, latestRegistration } from './datasetPackages';

const member = (datasetName: string, cut?: string) => ({ datasetName, originalFileName: datasetName + '.csv', relativePath: './' + datasetName + '.csv', cut });

describe('Dataset Package change note', () => {
  it('records the note per registration and treats the newest as current', () => {
    const pkg = createDatasetPackage({ sid: 'STU-001', packageName: 'Note test', type: 'SDTM', mode: 'Dummy', members: [member('DM', 'C01')], note: '  First intake ' });
    expect(latestRegistration(pkg)?.note).toBe('First intake');
    pkg.auditLog[0].at = '2020-01-01T00:00';
    addMembersToPackage(pkg.id, [member('AE', 'C02')], '');
    expect(latestRegistration(pkg)?.action).toBe('add-member');
    expect(latestRegistration(pkg)?.note).toBeUndefined();
    expect(pkg.auditLog.map((e) => e.note)).toEqual([undefined, 'First intake']);
  });
});
