'use client';
// The guided tour that points at parts of the screen, step by step.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';

// The first-run tour, or (with customSteps) a short tour of one menu the first time it opens.
export function OnboardingTour({ step, setStep, onSkip, onFinish, onTargetChange, mobileTargets = false, hasBooks = false, socialEnabled = false, customSteps = null, t }) {
  const [targetRect, setTargetRect] = useState(null);
  const [cardStyle, setCardStyle] = useState({});
  const [placementReady, setPlacementReady] = useState(false);
  const measurementRequestRef = useRef(0);
  const tourCardRef = useRef(null);
  const steps = useMemo(
    () => {
      if (customSteps) return customSteps;
      const welcome = { target: null, title: t('tourWelcomeTitle'), body: t('tourWelcome') };
      const search = { target: 'search', title: t('tourSearchTitle'), body: t('tourSearch') };
      const library = [
        ...(hasBooks ? [{ target: 'discovery', title: t('tourDiscoveryTitle'), body: t('tourDiscovery') }] : []),
        hasBooks
          ? { target: 'book-card', fallbackTarget: 'controls', title: t('tourBookCardTitle'), body: t('tourBookCard') }
          : { target: 'empty-library', title: t('tourEmptyLibraryTitle'), body: t('tourEmptyLibrary') },
      ];
      // Computers, down the sidebar: search, Discover, Friends, Inbox, You, Add book; then the
      // chips (with Sort and View) and the books.
      if (!mobileTargets) return [
        welcome,
        search,
        { target: 'desk-discover', title: t('tourDiscoverTabTitle'), body: t('tourDiscoverTab') },
        ...(socialEnabled ? [{ target: 'desk-friends', title: t('tourFriendsTitle'), body: t('tourFriends') }, { target: 'desk-inbox', title: t('tourInboxTitle'), body: t('tourInbox') }] : []),
        { target: 'profile', title: t('tourProfileTitle'), body: t('tourYou') },
        { target: 'add-book', title: t('tourAddBookTitle'), body: t('tourAddBook') },
        { target: 'filters-menu', title: t('tourChipsTitle'), body: t('tourChips') },
        ...library.filter((step) => step.target !== 'discovery'),
      ];
      // Phones: search and the filter button at the top (the sheet stays shut, so nothing covers
      // it), the Inbox bell, then the bottom bar left to right, and the books.
      return [
        welcome,
        search,
        { target: 'arrange', title: t('tourChipsTitle'), body: t('tourChips') },
        // The Inbox bell sits in the header; then the bottom bar from left to right.
        ...(socialEnabled ? [{ target: 'tab-inbox', title: t('tourInboxTitle'), body: t('tourInbox') }] : []),
        { target: 'tab-add', title: t('tourAddBookTitle'), body: t('tourAddBook') },
        ...(socialEnabled ? [{ target: 'tab-friends', title: t('tourFriendsTitle'), body: t('tourFriends') }] : []),
        { target: 'tab-discover', title: t('tourDiscoverTabTitle'), body: t('tourDiscoverTab') },
        { target: 'tab-profile', title: t('tourProfileTitle'), body: t('tourYou') },
        ...library.filter((item) => item.target !== 'discovery'),
        ...(socialEnabled ? [{ target: hasBooks ? 'book-card' : 'tab-friends', title: t('tourShareTitle'), body: t('tourShare') }] : []),
      ];
    },
    [customSteps, hasBooks, socialEnabled, mobileTargets, t],
  );
  const current = steps[step] || steps[0];
  const targetName = current.target;
  const isLast = step >= steps.length - 1;
  useEffect(() => { onTargetChange?.(current.target); }, [current.target, onTargetChange]);

  useLayoutEffect(() => {
    const requestId = measurementRequestRef.current + 1;
    measurementRequestRef.current = requestId;
    let frameId = 0;

    const isCurrentRequest = () => measurementRequestRef.current === requestId;
    // The first of target and fallback that is on the page with a size (a wrapper can be
    // display: contents, or hidden at this screen size).
    // The first of target and fallback that is on the page with a size. Phone and computer
    // layouts both exist in the page (one hidden), so every match is checked, not just the first.
    const findTarget = (attempt = 8) => [targetName, attempt >= 4 && current.fallbackTarget].filter(Boolean)
      .flatMap((name) => [...document.querySelectorAll(`[data-tour="${name}"]`)])
      .find((element) => { const rect = element.getBoundingClientRect(); return rect.width && rect.height; }) || null;

    function applyPlacement(target) {
      if (!isCurrentRequest()) return;
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;

      // Small controls get a snug ring that follows their shape (round buttons get a round ring).
      const targetPadding = rect.height <= 64 ? 4 : 8;
      const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
      const spotlight = {
        top: Math.max(4, rect.top - targetPadding),
        left: Math.max(4, rect.left - targetPadding),
        width: Math.min(window.innerWidth - 8, rect.width + targetPadding * 2),
        height: rect.height + targetPadding * 2,
        radius: radius >= Math.min(rect.width, rect.height) / 2 - 1 ? (Math.min(rect.width, rect.height) + targetPadding * 2) / 2 : radius ? radius + targetPadding : null,
      };
      const cardWidth = Math.min(390, window.innerWidth - 24);
      if (tourCardRef.current) tourCardRef.current.style.width = `${cardWidth}px`;
      const estimatedCardHeight = Math.min(tourCardRef.current?.offsetHeight || 230, window.innerHeight - 24);
      // Bottom of the screen by default; when that would cover the highlighted control, sit
      // above it, else below it, so the card never hides what it is describing.
      const bottomTop = Math.max(12, window.innerHeight - estimatedCardHeight - 12);
      const spotBottom = spotlight.top + spotlight.height;
      const wide = window.innerWidth >= 760;
      const below = spotBottom + 16;
      const above = spotlight.top - estimatedCardHeight - 16;
      // Wide screens: horizontally centred, right under the highlighted control (or above it
      // when there's no room), so it is close to every target yet never jumps side to side;
      // the toolbar steps all share one spot. Phones: the bottom of the screen.
      const top = wide
        ? (below + estimatedCardHeight <= window.innerHeight - 12 ? below : above >= 12 ? above : bottomTop)
        : spotBottom + 12 <= bottomTop ? bottomTop
          : above + 4 >= 12 ? above + 4
            : Math.min(bottomTop, spotBottom + 12);
      const left = (window.innerWidth - cardWidth) / 2;

      // Wide screens: a target too tall to clear (a whole panel) gets the card right beside it,
      // level with its middle, on whichever side has more room.
      const overlapsVertically = top < spotBottom && top + estimatedCardHeight > spotlight.top;
      const roomLeft = spotlight.left - 16, roomRight = window.innerWidth - (spotlight.left + spotlight.width) - 16;
      const besideLeft = roomLeft >= roomRight ? spotlight.left - 16 - cardWidth : spotlight.left + spotlight.width + 16;
      const fitsBeside = Math.max(roomLeft, roomRight) >= cardWidth + 12;
      const besideTop = Math.min(Math.max(12, spotlight.top + spotlight.height / 2 - estimatedCardHeight / 2), window.innerHeight - estimatedCardHeight - 12);
      const sideLeft = spotlight.left + spotlight.width / 2 > window.innerWidth / 2 ? 12 : window.innerWidth - cardWidth - 12;
      const beside = overlapsVertically && wide;
      // Computers: something in the sidebar gets the card right beside it, level with it, instead
      // of a card in the middle of the page far from what it describes.
      const inSidebar = wide && Boolean(target.closest('.desk-sidebar'));
      const finalLeft = inSidebar ? spotlight.left + spotlight.width + 16 : beside ? (fitsBeside ? besideLeft : sideLeft) : left;
      const finalTop = inSidebar ? besideTop : beside && fitsBeside ? besideTop : top;

      setTargetRect(spotlight);
      setCardStyle({ top: finalTop, left: finalLeft, width: cardWidth, transform: 'none' });
      setPlacementReady(true);
      return true;
    }

    // Nothing to highlight: the card still shows, centred, so the tour can't get stuck.
    function placeCentered() {
      if (!isCurrentRequest()) return;
      setTargetRect(null);
      setCardStyle({ top: '50%', left: '50%', width: Math.min(390, window.innerWidth - 24), transform: 'translate(-50%, -50%)' });
      setPlacementReady(true);
    }

    function measureTarget(shouldScroll, attempt = 0) {
      if (!isCurrentRequest()) return;
      const target = findTarget(attempt);
      if (!target) {
        if (attempt < 8) {
          frameId = window.requestAnimationFrame(() => measureTarget(shouldScroll, attempt + 1));
        } else placeCentered();
        return;
      }

      // Pinned bars (the phone's top bar and tab bar, the computer sidebar) are always on screen:
      // scrolling the page for them only pushed the page under the bar.
      const pinned = (node) => { for (let el = node; el && el !== document.body; el = el.parentElement) { const position = getComputedStyle(el).position; if (position === 'fixed' || position === 'sticky') return true; } return false; };
      if (shouldScroll && !pinned(target)) {
        // Centre, not start: at the top the pinned toolbar would cover the target.
        // A target taller than most of the screen (the editor's fields) is shown from its top.
        const tall = target.getBoundingClientRect().height > window.innerHeight * 0.6;
        target.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'nearest', behavior: 'auto' });
      }
      frameId = window.requestAnimationFrame(() => {
        if (!isCurrentRequest() || !applyPlacement(target)) {
          if (attempt < 8 && isCurrentRequest()) measureTarget(false, attempt + 1);
          else placeCentered();
        }
      });
    }

    setPlacementReady(false);
    setTargetRect(null);
    setCardStyle({});

    if (!targetName) {
      frameId = window.requestAnimationFrame(placeCentered);
    } else {
      frameId = window.requestAnimationFrame(() => measureTarget(true));
    }

    function remeasure() {
      if (!isCurrentRequest()) return;
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => measureTarget(false));
    }

    window.addEventListener('resize', remeasure);
    window.addEventListener('scroll', remeasure, true);
    // iPhone Safari moves its address bar after the page scrolls the target into view, which
    // shifts everything a little: measure again once that has settled.
    window.visualViewport?.addEventListener('resize', remeasure);
    window.visualViewport?.addEventListener('scroll', remeasure);
    const settle = window.setTimeout(remeasure, 400);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(settle);
      window.removeEventListener('resize', remeasure);
      window.removeEventListener('scroll', remeasure, true);
      window.visualViewport?.removeEventListener('resize', remeasure);
      window.visualViewport?.removeEventListener('scroll', remeasure);
    };
  }, [current.fallbackTarget, current.title, current.body, mobileTargets, step, targetName]);

  useEffect(() => {
    // The shared counted lock: a menu tour can end after its menu has already unlocked.
    const releaseScroll = lockBodyScroll();
    const appShell = document.querySelector('.app-shell');
    const surfaces = appShell ? [...appShell.children].filter((child) => !child.classList.contains('tour-layer')) : [];
    surfaces.forEach((surface) => {
      surface.inert = true;
      surface.setAttribute('aria-hidden', 'true');
    });
    return () => {
      surfaces.forEach((surface) => {
        surface.inert = false;
        surface.removeAttribute('aria-hidden');
      });
      releaseScroll();
    };
  }, []);

  useEffect(() => {
    function closeOnEscape(event) {
      if (event.key === 'Escape') { event.preventDefault(); onSkip(); return; }
      if (event.key !== 'Tab') return;
      const buttons = [...(tourCardRef.current?.querySelectorAll('button:not([disabled])') || [])];
      const first = buttons[0], last = buttons.at(-1);
      if (!first) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onSkip]);

  useEffect(() => {
    if (placementReady) tourCardRef.current?.querySelector('.tour-next-button')?.focus({preventScroll:true});
  }, [placementReady, step]);

  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-label={t('onboardingTour')}>
      {/* With a target, the spotlight's own shadow dims everything around it and the real
          control shows through, sharp and exactly in place. (A copy drawn over a dimmed page
          sat a few pixels off and looked doubled.) Without one, a plain dim. */}
      {!targetRect && <div className="tour-dim" />}
      {targetRect && (
        <>
          <div
            className="tour-spotlight"
            style={{
              top: targetRect.top,
              left: targetRect.left,
              width: targetRect.width,
              height: targetRect.height,
              ...(targetRect.radius ? { borderRadius: targetRect.radius } : {}),
            }}
          />
        </>
      )}
      {(
        <section ref={tourCardRef} className="tour-card glass" style={{...cardStyle,visibility:placementReady?'visible':'hidden'}}>
          <span>{t('onboardingStep', { current: step + 1, total: steps.length })}</span>
          <div className="tour-copy"><h3>{current.title}</h3><p>{current.body}</p></div>
          <div className="tour-actions">
            <button type="button" className="ghost-button tour-skip-button" onClick={onSkip}>
              {t('skipTour')}
            </button>
            <button type="button" className="ghost-button tour-back-button" onClick={() => setStep((currentStep) => Math.max(0, currentStep - 1))} disabled={step === 0}>
              {t('back')}
            </button>
            <button type="button" className="primary-button tour-next-button" onClick={() => (isLast ? onFinish() : setStep((currentStep) => Math.min(steps.length - 1, currentStep + 1)))}>
              {step === 0 && !customSteps ? t('startTour') : (isLast ? t('finish') : t('next'))}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
