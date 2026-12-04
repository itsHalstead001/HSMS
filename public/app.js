(() => {
  const themeToggle = document.querySelector('.theme-toggle');
  const root = document.documentElement;
  const storedTheme = (() => {
    try {
      return localStorage.getItem('hsms-theme');
    } catch {
      return null;
    }
  })();
  const initialTheme = storedTheme === 'light' || storedTheme === 'dark'
    ? storedTheme
    : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

  function applyTheme(theme) {
    root.dataset.theme = theme;
    if (!themeToggle) return;
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    themeToggle.setAttribute('aria-label', `Switch to ${nextTheme} mode`);
    themeToggle.setAttribute('title', `Switch to ${nextTheme} mode`);
    themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
    themeToggle.querySelector('.theme-icon').textContent = theme === 'dark' ? '☼' : '☾';
  }

  applyTheme(initialTheme);
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(nextTheme);
      try {
        localStorage.setItem('hsms-theme', nextTheme);
      } catch {
        // The current page still changes theme when persistent storage is unavailable.
      }
    });
  }

  const sidebar = document.querySelector('.sidebar');
  const shell = document.querySelector('.app-shell');
  const collapseToggle = document.querySelector('.sidebar-collapse-toggle');

  if (shell && collapseToggle) {
    let collapsed = true;
    try {
      const savedState = sessionStorage.getItem('hsms-sidebar-collapsed');
      if (savedState !== null) collapsed = savedState === 'true';
    } catch {
      // The sidebar remains usable for this page when persistent storage is unavailable.
    }

    const applySidebarState = (isCollapsed) => {
      shell.classList.toggle('sidebar-collapsed', isCollapsed);
      collapseToggle.setAttribute('aria-expanded', String(!isCollapsed));
      const label = isCollapsed ? 'Expand sidebar' : 'Collapse sidebar';
      collapseToggle.setAttribute('aria-label', label);
      collapseToggle.setAttribute('title', label);
      collapseToggle.querySelector('.sidebar-toggle-icon').textContent = isCollapsed ? '»' : '«';
    };

    applySidebarState(collapsed);
    collapseToggle.addEventListener('click', () => {
      collapsed = !shell.classList.contains('sidebar-collapsed');
      applySidebarState(collapsed);
      try {
        sessionStorage.setItem('hsms-sidebar-collapsed', String(collapsed));
      } catch {
        // The current page still responds when persistent storage is unavailable.
      }
    });
  }

  const toggle = document.querySelector('.menu-toggle');

  if (toggle && sidebar) {
    toggle.addEventListener('click', () => {
      const open = sidebar.classList.toggle('sidebar-open');
      toggle.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', (event) => {
      if (window.innerWidth > 800 || !sidebar.classList.contains('sidebar-open')) return;
      if (!sidebar.contains(event.target) && !toggle.contains(event.target)) {
        sidebar.classList.remove('sidebar-open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      if (!window.confirm(form.dataset.confirm)) event.preventDefault();
    });
  });

  document.querySelectorAll('[data-password-toggle]').forEach((button) => {
    const input = document.getElementById(button.getAttribute('aria-controls'));
    if (!input) return;
    button.addEventListener('click', () => {
      const showing = input.type === 'password';
      input.type = showing ? 'text' : 'password';
      button.textContent = showing ? 'Hide' : 'Show';
      button.setAttribute('aria-label', `${showing ? 'Hide' : 'Show'} password`);
      button.setAttribute('aria-pressed', String(showing));
    });
  });

  const registrationFeeInput = document.querySelector('[data-registration-fee-input]');
  const memberSubgroupSelect = document.querySelector('[data-registration-fee-subgroup-select]');
  const subgroupAssignmentMessage = document.querySelector('[data-subgroup-assignment-message]');
  if (registrationFeeInput && memberSubgroupSelect) {
    const requiredFeeCents = Math.round(Number(registrationFeeInput.dataset.requiredRegistrationFee) * 100);
    const updateSubgroupAvailability = () => {
      const paidCents = Math.round(Number(registrationFeeInput.value) * 100);
      const feeComplete = Number.isFinite(paidCents) && paidCents >= requiredFeeCents;
      memberSubgroupSelect.disabled = !feeComplete;
      memberSubgroupSelect.required = feeComplete;
      if (!feeComplete) memberSubgroupSelect.value = '';
      if (subgroupAssignmentMessage) subgroupAssignmentMessage.hidden = feeComplete;
    };
    registrationFeeInput.addEventListener('input', updateSubgroupAvailability);
    updateSubgroupAvailability();
  }

  const passwordInput = document.querySelector('[data-password-strength]');
  const strengthMeter = document.querySelector('[data-strength-meter]');
  const strengthLabel = document.querySelector('[data-strength-label]');
  if (passwordInput && strengthMeter && strengthLabel) {
    passwordInput.addEventListener('input', () => {
      const password = passwordInput.value;
      const checks = [
        password.length >= 12,
        password.length >= 16,
        /[a-z]/.test(password) && /[A-Z]/.test(password),
        /\d/.test(password),
        /[^A-Za-z0-9]/.test(password)
      ];
      const score = checks.filter(Boolean).length;
      const rating = password.length === 0 ? '' : score <= 2 ? 'weak' : score <= 3 ? 'fair' : 'strong';
      strengthMeter.style.width = `${score * 20}%`;
      strengthMeter.dataset.strength = rating;
      strengthLabel.textContent = password.length === 0
        ? 'Enter a password to check its strength.'
        : `${rating[0].toUpperCase()}${rating.slice(1)} · ${score} of 5 checks`;
    });
  }

  const roleSelect = document.querySelector('#role[name="role"]');
  const subgroupField = document.querySelector('[data-subgroup-field]');
  const subgroupSelect = document.querySelector('#subgroup_code[name="subgroup_code"]');
  if (roleSelect && subgroupField && subgroupSelect) {
    const syncSubgroupRequirement = () => {
      const required = ['subgroup_chairperson', 'subgroup_secretary'].includes(roleSelect.value);
      subgroupField.hidden = !required;
      subgroupSelect.required = required;
      if (!required) subgroupSelect.value = '';
    };
    roleSelect.addEventListener('change', syncSubgroupRequirement);
    syncSubgroupRequirement();
  }

  document.querySelectorAll('form[enctype="multipart/form-data"]').forEach((form) => {
    form.addEventListener('submit', () => {
      const button = form.querySelector('button[type="submit"]');
      if (button) {
        button.disabled = true;
        button.textContent = 'Uploading…';
      }
    });
  });
})();
