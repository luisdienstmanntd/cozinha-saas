import { useState } from 'react';
import {
  categoryName,
  countByCategory,
  storageLabels,
  type CatalogItem,
  type ProductCategory,
} from '../domain/catalog';
import { CategoryCards } from './CategoryCards';
import { CategoryIcon } from './CategoryIcon';

type Props = {
  items: readonly CatalogItem[];
  value: string;
  onChange: (id: string) => void;
  /** Há texto de busca ativo: mostra direto os itens encontrados, sem passar pelas categorias. */
  searching?: boolean;
  /** Nomes do grupo e do contador: ex. produtos ou preparações. */
  noun: { singular: string; plural: string };
};

// D-082: escolha em duas etapas (categoria → item) por cartões grandes, para celular e tablet. É uma
// camada sobre o seletor de sempre: o `<select>` do formulário continua existindo e guarda o valor, então
// nada muda no que é enviado nem nas regras do formulário.
export function ItemPicker({
  items,
  value,
  onChange,
  searching = false,
  noun,
}: Props) {
  const [category, setCategory] = useState<ProductCategory | null | undefined>(
    undefined,
  );
  const counts = countByCategory(items);
  const chosen = items.find((item) => item.id === value);
  // Só uma categoria (ou nenhuma categoria definida): pula a etapa de categorias.
  const single = counts.length === 1 ? counts[0]?.category : undefined;
  const current = category === undefined ? single : category;
  const list = searching
    ? items
    : current === undefined
      ? []
      : items.filter((item) => (item.category ?? null) === current);

  function products(source: readonly CatalogItem[]) {
    return (
      <ul className="item-cards" aria-label={`${noun.plural} para escolher`}>
        {source.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="item-card"
              aria-pressed={item.id === value}
              onClick={() => onChange(item.id)}
            >
              <span className="category-card-icon">
                <CategoryIcon category={item.category ?? null} size={24} />
              </span>
              <span className="category-card-text">
                <span className="category-card-name">{item.name}</span>
                <span className="category-card-count">
                  {item.unit}
                  {item.storage_condition
                    ? ` · ${storageLabels[item.storage_condition]}`
                    : ''}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  if (items.length === 0) return null;
  return (
    <div className="item-picker">
      {chosen && (
        <p className="item-picker-chosen" role="status">
          Escolhido: <strong>{chosen.name}</strong>
          {chosen.category ? ` (${categoryName(chosen.category)})` : ''}
        </p>
      )}
      {searching ? (
        products(list)
      ) : current === undefined ? (
        <>
          <p className="item-picker-step">Escolha a categoria</p>
          <CategoryCards
            label={`Categorias de ${noun.plural}`}
            counts={counts}
            selected={category}
            onSelect={setCategory}
            noun={[noun.singular, noun.plural]}
          />
        </>
      ) : (
        <>
          <p className="item-picker-step">
            Escolha {noun.singular === 'preparação' ? 'a' : 'o'} {noun.singular}
            {' — '}
            <strong>{categoryName(current)}</strong>
          </p>
          {products(list)}
          {single === undefined && (
            <button
              type="button"
              className="secondary"
              onClick={() => setCategory(undefined)}
            >
              Voltar às categorias
            </button>
          )}
        </>
      )}
    </div>
  );
}
