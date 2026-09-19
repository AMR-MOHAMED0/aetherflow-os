import re

with open('index.html', 'r', encoding='utf-8') as f:
    html = f.read()

buttons = re.findall(r'<button[^>]*>', html)
print(f"Total buttons in index.html: {len(buttons)}")
for b in buttons:
    if any(k in b for k in ['btn-neon', 'btn-primary', 'run-', 'btn-smart', 'analyze', 'synthesize', 'render', 'start', 'dl-']):
        print("BTN:", b[:120])
