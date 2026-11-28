'use strict';

const path = require('path');
const fs = require('fs');

const DEFAULTS = {
  enable: true,
  api: '/chathexo-api/chat',
  title: '博客问答',
  subtitle: '基于博客知识库的 AI 助手',
  assetsPath: 'chathexo',
  indexFile: 'chathexo/index.json',
};

const PLUGIN_NAME = 'chathexo';
const ASSETS_DIR = path.join(__dirname, 'src');

// ── 配置合并 ─────────────────────────────────────────────
hexo.extend.filter.register('before_generate', function () {
  const userCfg = hexo.config[PLUGIN_NAME] || {};
  hexo.config[PLUGIN_NAME] = Object.assign({}, DEFAULTS, userCfg);
  hexo.log.info('[chathexo] config loaded');
});

// ── 注入 head 资源 ────────────────────────────────────────
hexo.extend.injector.register('head_end', function () {
  const cfg = hexo.config[PLUGIN_NAME] || DEFAULTS;
  if (!cfg.enable) return '';
  const root = hexo.config.root || '/';
  return [
    `<link rel="stylesheet" href="${root}${cfg.assetsPath}/chathexo.css">`,
    `<meta name="chathexo-api" content="${cfg.api}">`,
    `<meta name="chathexo-index" content="${root}${cfg.indexFile}">`,
    `<meta name="chathexo-title" content="${cfg.title}">`,
    `<meta name="chathexo-subtitle" content="${cfg.subtitle}">`
  ].join('\n');
}, 'default');

// ── 注入 body 末尾 JS ─────────────────────────────────────
// 不用 hexo injector 的 body_end：Hexo 只替换页面中第一个 </body>，
// Butterfly ≥5.6 的 mermaid 内联脚本 JS 字符串里包含未转义的 </body>，
// 会导致脚本被注进内联 <script> 中段、页面 JS 语法错误。
// 改为 after_render:html 过滤器，定位文档末尾真实的 </body> 插入。
hexo.extend.filter.register('after_render:html', function (html) {
  const cfg = hexo.config[PLUGIN_NAME] || DEFAULTS;
  if (!cfg.enable) return html;
  if (typeof html !== 'string' || !html.length) return html;

  const root = hexo.config.root || '/';
  const snippet = `<script src="${root}${cfg.assetsPath}/chathexo.js" defer></script>`;
  if (html.includes(snippet)) return html;

  const idx = html.lastIndexOf('</body>');
  if (idx === -1) return html;
  return html.slice(0, idx) + snippet + '\n' + html.slice(idx);
}, 20);

// ── 静态资源 generator ────────────────────────────────────
hexo.extend.generator.register('chathexo_assets', function () {
  const cfg = hexo.config[PLUGIN_NAME] || DEFAULTS;
  if (!cfg.enable) return [];

  const cssPath = path.join(ASSETS_DIR, 'chathexo.css');
  const jsPath  = path.join(ASSETS_DIR, 'chathexo.js');

  const result = [];

  if (fs.existsSync(cssPath)) {
    result.push({
      path: `${cfg.assetsPath}/chathexo.css`,
      data: () => fs.createReadStream(cssPath)
    });
  }

  if (fs.existsSync(jsPath)) {
    result.push({
      path: `${cfg.assetsPath}/chathexo.js`,
      data: () => fs.createReadStream(jsPath)
    });
  }

  return result;
});
