import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createDatasetPackage } from '../../store/datasetPackages';
import { emit } from '../../store/store';
import { DatasetPage } from './DatasetPage';

describe('DatasetPage', () => {
  it('shows a newly uploaded package without switching category', () => {
    render(<DatasetPage sid="STU-001" />);
    act(() => {
      createDatasetPackage({ sid: 'STU-001', packageName: 'Fresh upload', type: 'RawData', mode: 'PROD', members: [{ datasetName: 'VS_RAW', originalFileName: 'vs.csv', relativePath: './vs.csv' }] });
      emit();
    });
    expect(screen.getByText('Fresh upload')).toBeTruthy();
  });

  it('shows one row per package, searches paths and version, and opens package details', () => {
    render(<DatasetPage sid="STU-001" />);
    fireEvent.click(screen.getAllByText('SDTM')[0]);
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'version 1.0' } });
    expect(screen.getAllByText('SDTM dummy v2')).toHaveLength(1);
    fireEvent.change(search, { target: { value: 'vs.sas' } });
    fireEvent.click(screen.getByText('SDTM dummy v2'));
    expect(screen.getByText('PKG-SD-001')).toBeTruthy();
    expect(screen.getByText('LB')).toBeTruthy();
    expect(screen.getAllByText('STU-001 SDTM Spec v1.0')).toHaveLength(2);
    expect(screen.queryByText('Synthetic')).toBeNull();
  });
});

describe('Dataset package detail', () => {
  it('deletes selected datasets, records history and archives the version', () => {
    render(<DatasetPage sid="STU-001" />);
    fireEvent.click(screen.getAllByText('ADaM')[0]);
    fireEvent.click(screen.getByText('ADaM dummy v1'));
    const drawer = screen.getByLabelText('Dataset package');
    fireEvent.click(within(drawer).getAllByRole('checkbox')[1]);
    fireEvent.click(within(drawer).getByRole('button', { name: 'Delete selected' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(within(drawer).queryByText('ADSL')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(screen.getAllByText('Deleted datasets').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByText('Archive version'));
    fireEvent.click(screen.getByRole('button', { name: 'Archive version' }));
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull();
  });
});
