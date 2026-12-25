export const EXAMPLES: { name: string; code: string; input?: string }[] = [
  { name: "Hello and a loop", code: `name = "world"
print(f"Hello, {name}!")

for i in range(1, 6):
    print(i, "squared is", i * i)
` },
  { name: "Ask for input", input: "Asha\n21", code: `name = input("Your name: ")
age = int(input("Your age: "))
print()
print(f"{name}, next year you will be {age + 1}.")
` },
  { name: "Lists and dictionaries", code: `marks = {"Maths": 82, "Science": 91, "English": 74}

for subject, mark in sorted(marks.items(), key=lambda x: -x[1]):
    print(f"{subject:<10}{mark:>4}")

average = sum(marks.values()) / len(marks)
print(f"\\nAverage: {average:.1f}")
` },
  { name: "Functions and errors", code: `def divide(a, b):
    try:
        return a / b
    except ZeroDivisionError:
        return "can't divide by zero"

print(divide(10, 4))
print(divide(10, 0))
` },
  { name: "Classes", code: `class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("Deposit must be positive")
        self.balance += amount

    def __repr__(self):
        return f"Account({self.owner!r}, balance={self.balance})"

a = Account("Ravi", 500)
a.deposit(250)
print(a)
` },
  { name: "Standard library: dates, statistics, CSV", code: `import csv, io, statistics
from datetime import date

print("Days to new year:", (date(date.today().year + 1, 1, 1) - date.today()).days)

data = "city,temp\\nHyderabad,34\\nPune,29\\nDelhi,38\\n"
rows = list(csv.DictReader(io.StringIO(data)))
temps = [int(r["temp"]) for r in rows]
print("Mean:", statistics.mean(temps), "Highest:", max(rows, key=lambda r: int(r["temp"]))["city"])
` },
];
