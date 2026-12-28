// Connect One account order helpers. The caller supplies the profile-bound connection key.
export function orderAccounts(rows, savedOrder, keyOf) {
 if (!Array.isArray(rows) || typeof keyOf !== 'function') throw new Error('invalid_account_order_input');
 const byKey = new Map(rows.map(row => [keyOf(row), row]));
 const result = [];
 const used = new Set();
 for (const key of Array.isArray(savedOrder) ? savedOrder : []) {
  if (typeof key !== 'string' || used.has(key) || !byKey.has(key)) continue;
  result.push(byKey.get(key));
  used.add(key);
 }
 for (const row of rows) {
  const key = keyOf(row);
  if (!used.has(key)) { result.push(row); used.add(key); }
 }
 return result;
}
export function moveAccountOrder(rows, selectedKey, direction, keyOf) {
 if (!Array.isArray(rows) || typeof keyOf !== 'function' || ![-1, 1].includes(direction)) throw new Error('invalid_account_order_input');
 const order = rows.map(keyOf), from = order.indexOf(selectedKey), to = from + direction;
 if (from < 0 || to < 0 || to >= order.length) return order;
 [order[from], order[to]] = [order[to], order[from]];
 return order;
}
