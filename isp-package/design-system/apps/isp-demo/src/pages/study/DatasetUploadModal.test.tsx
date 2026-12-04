import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DSP } from '../../store/datasetPackages';
import { DatasetUploadModal } from './DatasetUploadModal';

const pick = (name: string) => fireEvent.change(screen.getByTestId('ds-files-input'), { target: { files: [new File(['a'], name)] } });

describe('DatasetUploadModal', () => {
  it('requires protection for PROD files and saves a new package', async () => {
    render(<DatasetUploadModal sid="STU-001" type="SDTM" mode="PROD" pkgId={null} />);
    const upload = screen.getByRole('button', { name: 'Upload' }) as HTMLButtonElement;
    expect(upload.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: /Package name/ }), { target: { value: 'New PROD package' } });
    pick('dm.csv');
    await waitFor(() => expect(upload.disabled).toBe(false));
    fireEvent.click(upload);
    expect(screen.getByText('1 file still needs protection')).toBeTruthy();
    expect(screen.getByText('Required')).toBeTruthy();
    expect(DSP.packagesOf('STU-001').some((p) => p.packageName === 'New PROD package')).toBe(false);
  });

  it('blocks a duplicate path under the same Cut', async () => {
    render(<DatasetUploadModal sid="STU-001" type="SDTM" mode="Dummy" pkgId={null} />);
    pick('dm.csv');
    await screen.findByRole('textbox', { name: 'Cut, dm.csv' });
    pick('dm.csv');
    expect(await screen.findByText('Same path and Cut already added')).toBeTruthy();
  });

  it('applies the batch Cut to every file, which stays editable per file', async () => {
    render(<DatasetUploadModal sid="STU-001" type="SDTM" mode="Dummy" pkgId={null} />);
    pick('dm.csv');
    await screen.findByRole('textbox', { name: 'Cut, dm.csv' });
    pick('ae.csv');
    await screen.findByRole('textbox', { name: 'Cut, ae.csv' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Cut for all files' }), { target: { value: 'C09' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    const cut = (name: string) => screen.getByRole('textbox', { name: `Cut, ${name}` }) as HTMLInputElement;
    expect(cut('dm.csv').value).toBe('C09');
    expect(cut('ae.csv').value).toBe('C09');
    fireEvent.change(cut('ae.csv'), { target: { value: 'C10' } });
    expect(cut('dm.csv').value).toBe('C09');
    fireEvent.click(screen.getByRole('button', { name: 'Add more' }));
    expect(screen.getByRole('menuitem', { name: 'Choose folder' })).toBeTruthy();
  });
});
