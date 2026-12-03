import { wordDiff } from './wordDiff';

const marked = (a: string, b: string) => wordDiff(a, b).filter((s) => s.type !== 'same').map((s) => `${s.type}:${s.text}`);

describe('wordDiff', () => {
  it('小改只标变化的词，人群名整体标记', () => {
    expect(marked('N: participants in the Full Analysis Set. Percentages use N.', 'N: participants in the Safety Analysis Set. Percentages use N.'))
      .toEqual(['del:Full Analysis Set', 'ins:Safety Analysis Set']);
  });
  it('追加只标新增部分，拼回即新文本', () => {
    const b = 'Summary of Demographics and Baseline Characteristics';
    expect(marked('Summary of Demographics', b)).toEqual(['ins:and Baseline Characteristics']);
    expect(wordDiff('Summary of Demographics', b).map((s) => s.text).join('')).toBe(b);
  });
  it('大改整段旧、整段新', () => {
    expect(marked('Number of participants', 'Subjects with data')).toEqual(['del:Number of participants', 'ins:Subjects with data']);
  });
});
