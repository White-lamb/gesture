import './NotFoundPage.css';
import { toPublicPath } from '../../app/navigation';

export function NotFoundPage() {
  return (
    <section className="not-found">
      <p>404</p>
      <h1>页面不存在</h1>
      <a href={toPublicPath('/')}>返回首页</a>
    </section>
  );
}
