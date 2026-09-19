import sys

with open('index.html', 'r', encoding='utf-8') as f:
    for i, line in enumerate(f, 1):
        if 'id="view-' in line or 'class="view' in line:
            print(f'{i}: {line.strip()}')
