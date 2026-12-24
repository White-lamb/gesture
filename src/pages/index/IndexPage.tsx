import { Play } from 'lucide-react';
import { toolRoutes } from 'virtual:tool-routes';
import { ToolLink } from '../../app/navigation';
import title from './art/title.png';
import hand from './art/hand.webp';
import balance from './art/balance.webp';
import bird from './art/bird.webp';
import run from './art/run.webp';
import './IndexPage.css';

const covers: Record<string, string> = {
  '/gesture-camera-game': hand,
  '/gesture-balance-game': balance,
  '/gesture-flappy-bird': bird,
  '/gesture-giraffe-run': run,
};

export function IndexPage() {
  return (
    <section className="index-page">
      <h1><img src={title} alt="手势游戏合集" /></h1>
      <nav className="index-page__games" aria-label="选择游戏">
        {toolRoutes.map(({ path, title }) => (
          <ToolLink key={path} className="index-page__link" href={path} data-game={path}>
            <img src={covers[path]} alt="" />
            <span>
              {path === '/gesture-camera-game' ? '手势闯关' : title}
              <Play aria-hidden="true" fill="currentColor" />
            </span>
          </ToolLink>
        ))}
      </nav>
    </section>
  );
}
