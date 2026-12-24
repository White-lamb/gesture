const choices = [
  ['🙂', '微笑'], ['😀', '大笑'], ['😁', '咧嘴笑'], ['😂', '笑哭'], ['😎', '墨镜'],
  ['😍', '爱心眼'], ['😉', '眨眼'], ['😄', '开心'], ['😆', '眯眼笑'], ['🤩', '星星眼'],
  ['😮', '惊讶'], ['😴', '睡觉'], ['😌', '放松'], ['😋', '馋嘴'], ['😜', '吐舌'],
  ['😇', '天使'], ['😢', '流泪'], ['😡', '生气'], ['😳', '脸红'], ['😵', '晕倒'],
] as const;

export function EmojiPicker({ value, onChange }: { value: string; onChange: (glyph: string) => void }) {
  return <details className="flappy-emoji-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  }} onKeyDown={event => {
    if (event.key !== 'Escape' || !event.currentTarget.open) return;
    event.preventDefault();
    event.currentTarget.open = false;
    event.currentTarget.querySelector('summary')?.focus();
  }}>
    <summary role="button" aria-label="选择 Emoji">{value} <span aria-hidden="true">▾</span></summary>
    <div className="flappy-emoji-grid" role="group" aria-label="Emoji 选项">
      {choices.map(([glyph, label]) => <button key={glyph} type="button" aria-label={label}
        aria-pressed={value === glyph} onClick={event => {
          onChange(glyph);
          const picker = event.currentTarget.closest('details')!;
          picker.open = false;
          picker.querySelector('summary')?.focus();
        }}>{glyph}</button>)}
    </div>
  </details>;
}
