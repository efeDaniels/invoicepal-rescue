// Light / dark switch. Follows the device setting until the visitor chooses.
(function () {
  var root = document.documentElement
  var saved = null
  try { saved = localStorage.getItem('theme') } catch (e) { /* private mode */ }
  if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved)

  function current() {
    return root.getAttribute('data-theme') ||
      (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  }
  document.addEventListener('DOMContentLoaded', function () {
    var button = document.querySelector('.theme')
    if (!button) return
    function label() { button.textContent = current() === 'dark' ? 'Light mode' : 'Dark mode' }
    label()
    button.addEventListener('click', function () {
      var next = current() === 'dark' ? 'light' : 'dark'
      root.setAttribute('data-theme', next)
      try { localStorage.setItem('theme', next) } catch (e) { /* private mode */ }
      label()
    })
  })
})()
