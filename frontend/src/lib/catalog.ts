// Henkel TDS, page 1, "Typical properties of uncured material" and
// "Cure speed vs. substrate". Values are separate single-material tests.
export type Product = {
  code: string;
  revision: string;
  viscosity: string;
  rpm: number;
  fixture: Record<string, string>;
};

const common = { Neoprene: '<5', 'Nitrile rubber': '<5', ABS: '<5', PVC: '<5' };
export const products: Product[] = [
  {
    code: '401', revision: 'February 2012', viscosity: '100–120', rpm: 30,
    fixture: { ...common, Steel: '<5', Aluminum: '<5', Polycarbonate: '5–10', Oak: '15–30', Pine: '15–20' },
  },
  {
    code: '406', revision: 'February 2012', viscosity: '15–25', rpm: 30,
    fixture: { ...common, Steel: '20–45 (degreased)', Aluminum: '<5 (etched)', Polycarbonate: '10–20' },
  },
  {
    code: '480', revision: 'July 2024', viscosity: '100–200', rpm: 6,
    fixture: { Steel: '60–120 (degreased)', Aluminum: '10–30', Neoprene: '<20', 'Nitrile rubber': '<20',
      ABS: '20–50', PVC: '50–100', Polycarbonate: '30–90' },
  },
];

export const dataSheet = (code: string) => `https://datasheets.tdx.henkel.com/LOCTITE-${code}-en_GL.pdf`;
export const productPath = (code: string) => `/products/henkel/loctite-${code}`;
export const materials = Array.from(new Set([...products.flatMap(p => Object.keys(p.fixture)), 'EPDM', 'Polypropylene', 'Other'])).sort();

export function shortlist(a: string, b: string) {
  return products.filter(p => [a, b].every(key => !key || Object.prototype.hasOwnProperty.call(p.fixture, key)));
}
