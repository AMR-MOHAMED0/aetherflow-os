with open('styles.css', 'r', encoding='utf-8') as f:
    content = f.read()

import re
rules = re.findall(r'([^{]+)\{([^}]+)\}', content)
for sel, body in rules:
    if 'gradient' in body and any(k in sel for k in ['btn', 'button', 'run', 'render', 'analyze', 'synthesize', 'generate', 'cta', 'sonic', 'nv-']):
        print("SELECTOR:", sel.strip())
        for l in body.strip().split('\n'):
            if 'gradient' in l or 'background' in l:
                print("  ", l.strip())
