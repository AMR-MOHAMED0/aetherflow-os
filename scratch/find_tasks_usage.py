with open('server.py', 'r', encoding='utf-8') as f:
    for i, line in enumerate(f, 1):
        if 'TASKS[' in line or 'TASKS.get' in line or 'TASKS.pop' in line:
            print(f"{i:4d}: {line.strip()}")
