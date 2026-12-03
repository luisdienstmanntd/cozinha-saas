import {
  categoryName,
  type CategoryCount,
  type ProductCategory,
} from '../domain/catalog';
import { CategoryIcon } from './CategoryIcon';

type Props = {
  /** Nome acessível do grupo (ex.: "Categoria do produto"). */
  label: string;
  counts: readonly CategoryCount[];
  /** `undefined` = nenhuma escolha feita; `null` = "Sem categoria" escolhida. */
  selected: ProductCategory | null | undefined;
  onSelect: (category: ProductCategory | null) => void;
  /** Texto do contador: padrão "N produto(s)". */
  noun?: readonly [singular: string, plural: string];
};

// D-082: grade de cartões com ícone, nome e contagem. Cada cartão é um botão de alternância
// (aria-pressed), com alvo de toque de pelo menos 44 px; o nome da categoria vem em texto.
export function CategoryCards({
  label,
  counts,
  selected,
  onSelect,
  noun = ['produto', 'produtos'],
}: Props) {
  return (
    <ul className="category-cards" aria-label={label}>
      {counts.map(({ category, count }) => (
        <li key={category ?? 'none'}>
          <button
            type="button"
            className="category-card"
            aria-pressed={selected === category}
            onClick={() => onSelect(category)}
          >
            <span className="category-card-icon">
              <CategoryIcon category={category} />
            </span>
            <span className="category-card-text">
              <span className="category-card-name">
                {categoryName(category)}
              </span>
              <span className="category-card-count">
                {count} {count === 1 ? noun[0] : noun[1]}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
