import { writeCsv } from "@platform/dev-tools/engine";

export type SqlValue = string | number | null;
export interface SqlResult { sql: string; columns: string[]; rows: SqlValue[][]; total: number }
export interface TableInfo { name: string; type: string; columns: [name: string, type: string][] }

export const resultCsv = (r: SqlResult) => "\uFEFF" + writeCsv([r.columns, ...r.rows], ",", true);

/** Invented practice data: no real shop, people or prices. */
export const SAMPLE = `
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT, joined TEXT);
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT, price REAL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers(id), product_id INTEGER REFERENCES products(id), quantity INTEGER, ordered_on TEXT);
INSERT INTO customers VALUES (1,'Asha','Hyderabad','2025-01-14'),(2,'Ravi','Pune','2025-02-03'),(3,'Meera','Delhi','2025-02-20'),(4,'John','Toronto','2025-03-08'),(5,'Sana','Hyderabad','2025-04-11'),(6,'Luis','Madrid','2025-05-30');
INSERT INTO products VALUES (1,'Notebook','Stationery',60),(2,'Pen set','Stationery',120),(3,'Desk lamp','Home',850),(4,'Water bottle','Home',399),(5,'Backpack','Travel',1499);
INSERT INTO orders VALUES (1,1,1,5,'2025-05-02'),(2,1,3,1,'2025-05-09'),(3,2,5,1,'2025-05-12'),(4,3,2,3,'2025-06-01'),(5,4,4,2,'2025-06-15'),(6,5,1,10,'2025-06-18'),(7,5,5,1,'2025-07-04'),(8,2,2,2,'2025-07-21');
`;

export const QUERIES: { name: string; sql: string }[] = [
  { name: "See all customers", sql: "SELECT * FROM customers;" },
  { name: "Filter and sort", sql: "SELECT name, price\nFROM products\nWHERE price < 1000\nORDER BY price DESC;" },
  { name: "Join three tables", sql: "SELECT o.ordered_on, c.name AS customer, p.name AS product, o.quantity\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nJOIN products p ON p.id = o.product_id\nORDER BY o.ordered_on;" },
  { name: "Totals with GROUP BY", sql: "SELECT c.city, COUNT(*) AS orders, SUM(o.quantity * p.price) AS total\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nJOIN products p ON p.id = o.product_id\nGROUP BY c.city\nHAVING total > 500\nORDER BY total DESC;" },
  { name: "Customers with no orders", sql: "SELECT c.name\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\nWHERE o.id IS NULL;" },
  { name: "Running total (window function)", sql: "SELECT ordered_on, quantity,\n       SUM(quantity) OVER (ORDER BY ordered_on) AS running_total\nFROM orders;" },
  { name: "Add and change data", sql: "INSERT INTO customers (name, city, joined) VALUES ('Kiran', 'Warangal', '2025-08-01');\nUPDATE products SET price = price * 1.1 WHERE category = 'Home';\nSELECT * FROM products;" },
];
