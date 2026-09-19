with open('app.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Check matching brackets
brackets = {'{': '}', '(': ')', '[': ']'}
stack = []
for idx, char in enumerate(content):
    if char in '{[(':
        stack.append((char, idx))
    elif char in '}])':
        if not stack:
            print(f"Unmatched closing bracket {char} at char {idx}")
            break
        top, _ = stack.pop()
        expected = brackets[top]
        if char != expected:
            print(f"Mismatched bracket at char {idx}: got {char}, expected {expected}")
            break
else:
    if stack:
        print(f"Unmatched open brackets remaining: {len(stack)}")
    else:
        print("Brackets perfectly balanced in app.js!")
