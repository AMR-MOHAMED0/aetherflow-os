with open('app.js', 'r', encoding='utf-8') as f:
    for i, line in enumerate(f, 1):
        if 'autoResolveMeta' in line:
            print(f"{i}: {line.strip()}")
