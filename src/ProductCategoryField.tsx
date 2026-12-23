import { useState } from "react";
import { categoryName, productCategories } from "./productFields";
export default function ProductCategoryField({
  categories,
  current = "",
  onValueChange,
}: {
  categories: unknown[];
  current?: string;
  onValueChange?: (value: string) => void;
}) {
  const options = productCategories(categories, current);
  const [selected, setSelected] = useState(() =>
      categoryName(current, options),
    ),
    [custom, setCustom] = useState("");
  const value =
    selected === "__new__" ? categoryName(custom, options) : selected;
  return (
    <div className="product-category-field">
      <label className="field">
        <span>Category</span>
        <select
          value={selected}
          required
          onChange={(event) => {
            setSelected(event.target.value);
            onValueChange?.(
              event.target.value === "__new__" ? custom : event.target.value,
            );
          }}
        >
          <option value="" disabled>
            Select a category
          </option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value="__new__">+ Add a new category</option>
        </select>
      </label>
      {selected === "__new__" && (
        <label className="field">
          <span>New category name</span>
          <input
            value={custom}
            onChange={(event) => {
              setCustom(event.target.value);
              onValueChange?.(categoryName(event.target.value, options));
            }}
            required
            pattern={".*\\S.*"}
            maxLength={80}
            placeholder="e.g. Watches"
            autoFocus
          />
        </label>
      )}
      <input type="hidden" name="category" value={value} />
      <p className="field-help">
        Categories are shared with your product filters and Depop Tools.
      </p>
    </div>
  );
}
