import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js/lib/common'
import 'highlight.js/styles/github.css'
import 'github-markdown-css/github-markdown-light.css'

const md = new MarkdownIt({
  html: true,
  linkify: true,
  breaks: false,
  highlight(code, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return `<pre class="hljs"><code>${hljs.highlight(code, {
          language: lang,
          ignoreIllegals: true
        }).value}</code></pre>`
      } catch {
        // 落回纯文本
      }
    }
    return `<pre class="hljs"><code>${md.utils.escapeHtml(code)}</code></pre>`
  }
})

const defaultLinkOpen =
  md.renderer.rules.link_open ||
  ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('target', '_blank')
  tokens[idx].attrSet('rel', 'noopener noreferrer')
  return defaultLinkOpen(tokens, idx, options, env, self)
}

export function stripFrontmatter(content) {
  return String(content || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
}

const defaultImageRender =
  md.renderer.rules.image ||
  ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options))

function isRemote(src) {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(src)
}

function dirnameOf(relPath) {
  const normalized = String(relPath || '').split('\\').join('/')
  const index = normalized.lastIndexOf('/')
  return index === -1 ? '' : normalized.slice(0, index)
}

/** 把相对图片路径解析为仓库内绝对路径，再交给后端静态接口 */
export function resolveImageSrc(src, notePath) {
  if (!src || isRemote(src)) return src
  const clean = src.split('?')[0].split('#')[0]
  let decoded = clean
  try {
    decoded = decodeURIComponent(clean)
  } catch {
    // 保持原样
  }
  const segments = [...dirnameOf(notePath).split('/'), ...decoded.split('/')]
  const stack = []
  for (const segment of segments) {
    if (!segment || segment === '.') continue
    if (segment === '..') stack.pop()
    else stack.push(segment)
  }
  return `/api/assets?path=${encodeURIComponent(stack.join('/'))}`
}

md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx]
  const srcIndex = token.attrIndex('src')
  if (srcIndex >= 0) {
    token.attrs[srcIndex][1] = resolveImageSrc(token.attrs[srcIndex][1], env?.notePath)
  }
  return defaultImageRender(tokens, idx, options, env, self)
}

export function renderMarkdown(content, notePath) {
  return md.render(stripFrontmatter(content), { notePath })
}
