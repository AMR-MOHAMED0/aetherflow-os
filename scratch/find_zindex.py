with open('styles.css', 'r', encoding='utf-8') as f:
    for i, line in enumerate(f, 1):
        if any(k in line.lower() for k in ['modal', 'dialog', 'backdrop', 'overlay', 'dropdown', 'z-index', 'pointer-events']):
            print(f"{i:4d}: {line.strip()}")
