with open('styles.css', 'r', encoding='utf-8') as f:
    for i, line in enumerate(f, 1):
        if any(k in line for k in ['btn-neon', 'btn-primary', 'analyze-btn', 'synthesize-btn', 'sonic-render-btn', 'btn-smart', 'glow-btn', 'btn-download']):
            print(f"{i:4d}: {line.strip()}")
