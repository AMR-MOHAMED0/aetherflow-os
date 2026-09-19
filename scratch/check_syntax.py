with open('app.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

in_str = None
in_comment = False
in_line_comment = False
stack = []
i = 0
n = len(text)

while i < n:
    ch = text[i]
    if in_comment:
        if ch == '*' and i + 1 < n and text[i+1] == '/':
            in_comment = False
            i += 2
            continue
        i += 1
        continue
    if in_line_comment:
        if ch == '\n':
            in_line_comment = False
        i += 1
        continue
    if in_str:
        if ch == '\\':
            i += 2
            continue
        if ch == in_str:
            in_str = None
        i += 1
        continue

    if ch in ('"', "'", '`'):
        in_str = ch
        i += 1
        continue
    if ch == '/' and i + 1 < n and text[i+1] == '*':
        in_comment = True
        i += 2
        continue
    if ch == '/' and i + 1 < n and text[i+1] == '/':
        in_line_comment = True
        i += 2
        continue

    if ch in '{[(':
        line_no = text.count('\n', 0, i) + 1
        stack.append((ch, i, line_no))
    elif ch in '}])':
        line_no = text.count('\n', 0, i) + 1
        if not stack:
            print(f'Unmatched closing {ch} at line {line_no}')
        else:
            top, pos, top_line = stack.pop()
            if (top == '{' and ch != '}') or (top == '[' and ch != ']') or (top == '(' and ch != ')'):
                print(f'Mismatched {top} (line {top_line}) with {ch} (line {line_no})')
    i += 1

print(f'Remaining unmatched in stack: {len(stack)}')
for top, pos, line_no in stack:
    print(f'Unclosed {top} from line {line_no}')
