import { formatMoney, includedGst, toMoney } from '@utils/money';

describe('money', () => {
  it('takes one eleventh of the price as GST', () => {
    expect(includedGst(110)).toBe(10);
    expect(includedGst(189)).toBe(17.18);
    expect(includedGst(0)).toBe(0);
  });

  it('shows dollars and cents, and the code of other currencies', () => {
    expect(formatMoney(1189)).toBe('$1,189.00');
    expect(formatMoney(5.5, 'AUD')).toBe('$5.50');
    expect(formatMoney(3850, 'INR')).toBe('INR 3,850.00');
    expect(formatMoney(null)).toBe('$0.00');
  });

  it('rounds to whole cents', () => {
    expect(toMoney(0.1 + 0.2)).toBe(0.3);
  });
});
