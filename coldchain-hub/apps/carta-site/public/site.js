const root = document.documentElement
const words = ['Systems', 'Portals', 'Forms', 'Reports']
const anchor = document.querySelector('h1 > span')
const word = document.querySelector('.word')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const copyButton = document.querySelector('.command')
const statusText = document.querySelector('[role=status]')
const code = document.querySelector('code')
let resetStatus

copyButton.addEventListener('click', async () => {
  clearTimeout(resetStatus)
  statusText.classList.remove('error')
  try {
    await navigator.clipboard.writeText(code.textContent)
    copyButton.classList.add('copied')
    statusText.textContent = 'Command copied.'
  } catch {
    copyButton.classList.remove('copied')
    const range = document.createRange()
    range.selectNodeContents(code)
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    statusText.classList.add('error')
    statusText.textContent = 'Selected. Copy from your browser menu.'
  }
  resetStatus = setTimeout(() => {
    copyButton.classList.remove('copied')
    statusText.textContent = ''
  }, copyButton.classList.contains('copied') ? 1600 : 3000)
})

let elapsed = 0
let previousTime
let frame
let currentWord
const period = 5000
const wordLead = 200
const art = createArtwork(document.querySelector('canvas'))

const dot = word.querySelector('.dot')

function rollLetters(letters, outgoing) {
  const frames = outgoing
    ? [
        { opacity: 1, transform: 'none', filter: 'blur(0)' },
        { opacity: 0.68, transform: 'translateY(-.09em) scaleY(1.12)', filter: 'blur(.052em)', offset: 0.42 },
        { opacity: 0, transform: 'translateY(-.38em) scaleY(1.35)', filter: 'blur(.16em)' },
      ]
    : [
        { opacity: 0, transform: 'translateY(.4em) scaleY(1.35)', filter: 'blur(.16em)' },
        { opacity: 0.8, filter: 'blur(.055em)', offset: 0.76 },
        { opacity: 1, filter: 'blur(0)', offset: 0.96 },
        { opacity: 1, transform: 'none', filter: 'blur(0)' },
      ]
  Array.from(letters.children).forEach((glyph, i) => {
    const delay = (i / (letters.childElementCount - 1)) * 235
    glyph.animate(frames, {
      delay: outgoing ? delay : delay + 95,
      duration: outgoing ? 300 : 565,
      easing: outgoing ? 'linear' : 'cubic-bezier(.21,.76,.23,1)',
      fill: outgoing ? 'forwards' : 'backwards',
    })
  })
}

function setWord(index, animate) {
  const previous = word.querySelector('.letters')
  const before = previous?.getBoundingClientRect()
  currentWord = index
  const next = document.createElement('span')
  next.className = 'letters'
  for (const char of words[index]) {
    const glyph = document.createElement('span')
    glyph.className = 'glyph'
    glyph.textContent = char
    next.append(glyph)
  }
  word.replaceChildren(next, dot)
  if (!animate || !previous) return

  const after = next.getBoundingClientRect()
  const shift = before.left - after.left
  const endShift = before.right - after.right
  const timing = { duration: 625, easing: 'cubic-bezier(.45,0,.16,1)' }
  const translate = (x) => 'translateX(' + x + 'px)'
  if (getComputedStyle(word).display !== 'block') {
    anchor.animate([{ transform: translate(shift) }, { transform: 'none' }], timing)
  }
  dot.animate([{ transform: translate(endShift) }, { transform: 'none' }], timing)
  next.animate([
    { transform: translate(shift) + ' scaleX(' + before.width / after.width + ')' },
    { transform: 'none' },
  ], timing)
  previous.classList.add('outgoing')
  word.append(previous)
  const exit = previous.animate([
    { transform: translate(shift) },
    { transform: 'scaleX(' + after.width / before.width + ')' },
  ], timing)
  exit.onfinish = () => previous.remove()
  rollLetters(previous, true)
  rollLetters(next, false)
}

function render(time) {
  if (previousTime !== undefined) elapsed += Math.max(0, Math.min(150, time - previousTime))
  previousTime = time
  const phase = elapsed % period
  const index = Math.floor(elapsed / period) % words.length
  const wordIndex = reduced.matches ? index : Math.floor((elapsed + wordLead) / period) % words.length
  if (wordIndex !== currentWord) setWord(wordIndex, !reduced.matches)
  if (root.dataset.shot !== String(index)) root.dataset.shot = index
  art.draw(phase / period, index)
  if (!reduced.matches) frame = requestAnimationFrame(render)
}

function run() {
  cancelAnimationFrame(frame)
  previousTime = undefined
  if (reduced.matches) {
    if (currentWord === undefined) elapsed = period * 0.32
    for (const animation of document.getAnimations()) animation.finish()
  }
  render(performance.now())
}

function resize() {
  art.resize()
  run()
}

reduced.onchange = run
window.addEventListener('resize', resize)
resize()
