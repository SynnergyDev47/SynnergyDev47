/**
 * Mejoras progresivas para el proceso por fases y las fichas expandibles del equipo.
 */

(function () {
  const processFlow = document.querySelector('[data-process-flow]');

  if (processFlow) {
    const tabs = Array.from(processFlow.querySelectorAll('[role="tab"]'));
    const panels = Array.from(processFlow.querySelectorAll('[role="tabpanel"]'));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let activeIndex = Math.max(0, tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true'));
    let transitionTimer;
    let autoplayTimer;
    const autoplayDelay = 7000;

    const showPanel = (nextIndex, moveFocus = false) => {
      if (nextIndex === activeIndex || nextIndex < 0 || nextIndex >= tabs.length) return;

      window.clearTimeout(transitionTimer);
      const currentPanel = panels[activeIndex];
      const nextPanel = panels[nextIndex];
      const completeChange = () => {
        currentPanel.hidden = true;
        currentPanel.classList.remove('is-leaving');
        nextPanel.hidden = false;
        nextPanel.classList.add('is-entering');

        requestAnimationFrame(() => {
          requestAnimationFrame(() => nextPanel.classList.remove('is-entering'));
        });
      };

      tabs[activeIndex].setAttribute('aria-selected', 'false');
      tabs[activeIndex].tabIndex = -1;
      tabs[nextIndex].setAttribute('aria-selected', 'true');
      tabs[nextIndex].tabIndex = 0;

      if (reducedMotion.matches) {
        completeChange();
      } else {
        currentPanel.classList.add('is-leaving');
        transitionTimer = window.setTimeout(completeChange, 150);
      }

      activeIndex = nextIndex;
      if (moveFocus) tabs[nextIndex].focus();
      if (moveFocus) {
        tabs[nextIndex].scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
      }
    };

    const restartAutoplay = () => {
      window.clearTimeout(autoplayTimer);
      if (reducedMotion.matches || document.hidden || tabs.length < 2) return;

      autoplayTimer = window.setTimeout(() => {
        showPanel((activeIndex + 1) % tabs.length);
        restartAutoplay();
      }, autoplayDelay);
    };

    tabs.forEach((tab, index) => {
      tab.tabIndex = index === activeIndex ? 0 : -1;
      tab.addEventListener('click', () => {
        showPanel(index);
        restartAutoplay();
      });
      tab.addEventListener('keydown', (event) => {
        const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();

        let nextIndex = index;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
        if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
        if (event.key === 'Home') nextIndex = 0;
        if (event.key === 'End') nextIndex = tabs.length - 1;
        showPanel(nextIndex, true);
        restartAutoplay();
      });
    });

    const initialPanelIndex = panels.findIndex((panel) => `#${panel.id}` === window.location.hash);
    panels.forEach((panel, index) => {
      panel.hidden = index !== activeIndex;
    });
    processFlow.classList.add('is-enhanced');

    if (initialPanelIndex >= 0 && initialPanelIndex !== activeIndex) {
      showPanel(initialPanelIndex);
    }

    document.addEventListener('visibilitychange', restartAutoplay);
    reducedMotion.addEventListener?.('change', restartAutoplay);
    restartAutoplay();
  }

  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const layoutDuration = 460;
  const expansionDuration = 540;

  const animateReorder = (items, updateLayout) => {
    if (motionPreference.matches || typeof items[0]?.animate !== 'function') {
      updateLayout();
      return;
    }

    const firstRects = new Map(items.map((item) => [item, item.getBoundingClientRect()]));
    updateLayout();

    items.forEach((item) => {
      const first = firstRects.get(item);
      const last = item.getBoundingClientRect();
      const deltaX = first.left - last.left;
      const deltaY = first.top - last.top;
      if (!deltaX && !deltaY) return;

      item.animate(
        [
          { transform: `translate(${deltaX}px, ${deltaY}px)` },
          { transform: 'translate(0, 0)' }
        ],
        {
          duration: layoutDuration,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        }
      );
    });
  };

  const setupExpandableGroup = ({
    container,
    itemSelector,
    buttonSelector,
    detailsSelector,
    labelSelector,
    labels,
    readyKey,
    exclusive = true,
    promote = true,
    scrollOnOpen = true
  }) => {
    if (!container || container.dataset[readyKey] === 'true') return;

    const items = Array.from(container.querySelectorAll(itemSelector));
    if (!items.length) return;
    container.dataset[readyKey] = 'true';
    let operationId = 0;

    const updateLabel = (item, state) => {
      if (!labelSelector || !labels) return;
      const label = item.querySelector(labelSelector);
      if (label) label.textContent = labels[state];
    };

    const closeItem = (item, restoreFocus = false) => new Promise((resolve) => {
      const button = item.querySelector(buttonSelector);
      const details = item.querySelector(detailsSelector);
      if (!button || !details) {
        resolve();
        return;
      }

      const wasOpen = button.getAttribute('aria-expanded') === 'true';
      item.classList.remove('is-expanded');
      button.setAttribute('aria-expanded', 'false');
      updateLabel(item, 'open');

      const finishClosing = () => {
        details.hidden = true;
        if (promote) {
          animateReorder(items, () => item.classList.remove('is-promoted'));
        } else {
          item.classList.remove('is-promoted');
        }
        if (restoreFocus) button.focus();
        resolve();
      };

      if (!wasOpen || motionPreference.matches) {
        finishClosing();
      } else {
        window.setTimeout(finishClosing, expansionDuration);
      }
    });

    const openItem = async (item, token) => {
      const currentItem = exclusive
        ? items.find((candidate) => candidate.querySelector(buttonSelector)?.getAttribute('aria-expanded') === 'true')
        : null;
      if (currentItem && currentItem !== item) await closeItem(currentItem);
      if (token !== operationId) return;

      const button = item.querySelector(buttonSelector);
      const details = item.querySelector(detailsSelector);
      if (!button || !details) return;

      if (promote) animateReorder(items, () => item.classList.add('is-promoted'));
      button.setAttribute('aria-expanded', 'true');
      updateLabel(item, 'close');
      details.hidden = false;

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          item.classList.add('is-expanded');
          if (scrollOnOpen) {
            window.setTimeout(() => {
              item.scrollIntoView({
                behavior: motionPreference.matches ? 'auto' : 'smooth',
                block: 'start'
              });
            }, motionPreference.matches ? 0 : layoutDuration);
          }
        });
      });
    };

    items.forEach((item) => {
      const button = item.querySelector(buttonSelector);
      if (!button) return;

      button.addEventListener('click', async () => {
        const token = ++operationId;
        const shouldOpen = button.getAttribute('aria-expanded') !== 'true';
        if (shouldOpen) {
          await openItem(item, token);
        } else {
          await closeItem(item);
        }
      });
    });

    container.addEventListener('keydown', async (event) => {
      if (event.key !== 'Escape') return;
      const eventItem = event.target.closest?.(itemSelector);
      const expandedItem = eventItem?.querySelector(buttonSelector)?.getAttribute('aria-expanded') === 'true'
        ? eventItem
        : items.find((item) => item.querySelector(buttonSelector)?.getAttribute('aria-expanded') === 'true');
      if (!expandedItem) return;
      ++operationId;
      event.preventDefault();
      await closeItem(expandedItem, true);
    });
  };

  const setupTeamCards = () => {
    setupExpandableGroup({
      container: document.querySelector('[data-team-grid]'),
      itemSelector: '.team-card',
      buttonSelector: '.team-card__toggle',
      detailsSelector: '.team-card__details',
      readyKey: 'teamInteractionsReady'
    });
  };

  setupTeamCards();
  document.addEventListener('team-cards-rendered', setupTeamCards);

  setupExpandableGroup({
    container: document.querySelector('[data-method-articles]'),
    itemSelector: '.method-article',
    buttonSelector: '.method-article__toggle',
    detailsSelector: '.method-article__details',
    labelSelector: '.method-article__label',
    labels: document.documentElement.lang.startsWith('en')
      ? { open: 'Read more', close: 'Close' }
      : { open: 'Leer más', close: 'Cerrar' },
    readyKey: 'methodInteractionsReady',
    exclusive: false,
    promote: false,
    scrollOnOpen: true
  });
})();
