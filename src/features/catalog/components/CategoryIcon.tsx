import type { ProductCategory } from '../domain/catalog';

// D-082: ícones próprios (traço simples, 24 × 24, sem preenchimento), um por tipo de alimento. São
// decorativos: o nome da categoria sempre aparece em texto ao lado (aria-hidden aqui).
const paths: Record<ProductCategory | 'none', string[]> = {
  carnes: [
    'M4.5 11c0-4 3.6-6.5 8-6 4.4.5 7.5 3 7 7.2-.5 4-3.8 6.8-8.2 6.3C7 18 4.5 14.6 4.5 11z',
    'M8.5 11.5c1.3-1.4 2.6 1.4 4 0s2.6 1.4 4 0',
  ],
  aves: [
    'M20.5 9a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z',
    'M11.2 12.8 6 18',
    'M6 18a1.5 1.5 0 1 0-2.1 2.1A1.5 1.5 0 0 0 6 18zm0 0 2 2a1.5 1.5 0 1 0 2-2.1',
  ],
  peixes: [
    'M3 12c2.4-3.8 6-5.6 10-4.8 2.4.5 4.4 2.2 5.4 4.8-1 2.6-3 4.3-5.4 4.8-4 .8-7.6-1-10-4.8z',
    'M18.4 12 22 8.6v6.8z',
    'M8 11.2h.01',
  ],
  laticinios: [
    'M8 3h8l1.5 4v12.5a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5V7z',
    'M6.5 7h11M9.5 12.5h5M9.5 16h5',
  ],
  ovos: ['M12 3c3.3 0 6 5 6 9.5a6 6 0 0 1-12 0C6 8 8.7 3 12 3z'],
  hortalicas: [
    'M19.5 4.5c-6.8-.4-12 3.4-12.5 9.2-.2 2 .6 3.4 1.5 4.3.9.9 2.4 1.7 4.4 1.5 5.8-.6 8.9-5.2 6.6-15z',
    'M4.5 20.5C7 15 10 12 14 9.5',
  ],
  frutas: [
    'M12 8.2c-2-1.6-6-1.4-7 2.2-1 3.5.9 8.6 4.2 9.6 1.1.3 1.9-.2 2.8-.2s1.7.5 2.8.2c3.3-1 5.2-6.1 4.2-9.6-1-3.6-5-3.8-7-2.2z',
    'M12 8.2c0-2 .8-3.6 2.5-4.7',
  ],
  graos: [
    'M12 21V8',
    'M12 8c-2.2 0-3.5-1.6-3.5-3.8 2.2 0 3.5 1.6 3.5 3.8zm0 0c2.2 0 3.5-1.6 3.5-3.8-2.2 0-3.5 1.6-3.5 3.8z',
    'M12 14c-2.2 0-3.5-1.6-3.5-3.8 2.2 0 3.5 1.6 3.5 3.8zm0 0c2.2 0 3.5-1.6 3.5-3.8-2.2 0-3.5 1.6-3.5 3.8z',
    'M12 20c-2.2 0-3.5-1.6-3.5-3.8 2.2 0 3.5 1.6 3.5 3.8zm0 0c2.2 0 3.5-1.6 3.5-3.8-2.2 0-3.5 1.6-3.5 3.8z',
  ],
  paes: [
    'M4 11.5C4 7.9 7.6 5.5 12 5.5s8 2.4 8 6c0 1-.5 1.5-1.2 1.7V18a1.5 1.5 0 0 1-1.5 1.5H6.7A1.5 1.5 0 0 1 5.2 18v-4.8C4.5 13 4 12.5 4 11.5z',
    'M9 9.5l1 2.5m3-2.5 1 2.5',
  ],
  bebidas: [
    'M7 4h10l-1.2 15.2a1.5 1.5 0 0 1-1.5 1.3H9.7a1.5 1.5 0 0 1-1.5-1.3z',
    'M7.4 9.5h9.2M14.5 4l1-2',
  ],
  temperos: [
    'M9 3.5h6v3H9zM8 6.5h8v1.5a3 3 0 0 1 1 2.2V19a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19v-8.8A3 3 0 0 1 8 8z',
    'M11 4.8h.01M13 4.8h.01M10 13h4M10 16h4',
  ],
  molhos: [
    'M10 3h4v3.2c0 .8.4 1.3 1.1 1.9C16.4 9.3 17 10.5 17 12v7.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5V12c0-1.5.6-2.7 1.9-3.9C9.6 7.5 10 7 10 6.2z',
    'M7.2 13h9.6M12 15.2c1 1.2 1.5 2 1.5 2.7a1.5 1.5 0 0 1-3 0c0-.7.5-1.5 1.5-2.7z',
  ],
  pastosos_doces: [
    'M7 5h10v2.2a2.5 2.5 0 0 1 1 2V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V9.2a2.5 2.5 0 0 1 1-2z',
    'M6 11.5h12M6 16h12',
    'M12 5V3.5',
  ],
  outros: ['M4 8l8-4 8 4v9l-8 4-8-4z', 'M4 8l8 4 8-4M12 12v9'],
  none: ['M4 7h16v12H4zM9 7V5h6v2'],
};

type Props = { category: ProductCategory | null; size?: number };

export function CategoryIcon({ category, size = 28 }: Props) {
  return (
    <svg
      className="category-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[category ?? 'none'].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
