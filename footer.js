(() => {
  const mount = document.querySelector('[data-site-footer]');
  if (!mount) return;

  fetch('/templates/footer.html')
    .then(response => {
      if (!response.ok) throw new Error(`Footer request failed (${response.status})`);
      return response.text();
    })
    .then(markup => {
      mount.insertAdjacentHTML('beforebegin', markup);
      mount.remove();

      const footer = document.querySelector('.fn-footer');
      if (!footer) throw new Error('Footer fragment did not contain the expected footer element');

      footer.addEventListener('click', event => {
        const scrollTop = event.target.closest('[data-scroll-top]');
        if (scrollTop) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        const appNotice = event.target.closest('[data-app-notice]');
        if (appNotice) {
          if (typeof window.toast === 'function') {
            window.toast('The KTIMES app is coming soon.', 'info');
          }
          return;
        }

        const actionLink = event.target.closest('[data-footer-action], [data-footer-modal]');
        if (!actionLink) return;

        const action = actionLink.dataset.footerAction;
        const infoKey = actionLink.dataset.footerModal;
        if (action === 'size-guide' && typeof window.openSizeGuide === 'function') {
          event.preventDefault();
          window.openSizeGuide();
        } else if (infoKey && typeof window.openInfoModal === 'function') {
          event.preventDefault();
          window.openInfoModal(infoKey);
        }
      });

      const signupForm = footer.querySelector('[data-footer-signup]');
      if (signupForm) {
        signupForm.addEventListener('submit', event => {
          event.preventDefault();
          const input = signupForm.querySelector('input');
          const status = signupForm.querySelector('[data-footer-status]');
          if (typeof window.handleFooterNewsletter === 'function') {
            window.handleFooterNewsletter();
          } else if (status) {
            status.textContent = input && input.value.trim()
              ? 'Thanks for your interest in KTIMES updates.'
              : 'Please enter a phone number or email.';
          }
        });
      }
    })
    .catch(error => {
      console.error('Unable to load the KTIMES footer.', error);
    });
})();
