import { ArrowLeft } from 'lucide-react';
import { ToolLink } from './navigation';
import './GameBack.css';

export function GameBack() {
  return (
    <ToolLink className="game-back" href="/" aria-label="返回合集" title="返回合集">
      <ArrowLeft aria-hidden="true" size={26} strokeWidth={3.5} />
    </ToolLink>
  );
}
