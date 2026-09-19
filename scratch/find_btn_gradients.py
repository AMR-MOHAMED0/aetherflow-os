with open('styles.css', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i, line in enumerate(lines, 1):
    if 'gradient' in line and any(k in line.lower() for k in ['btn', 'button', 'cta', 'run', 'render', 'analyze', 'synthesize', 'generate']):
        print(f"{i:4d}: {line.strip()}")
