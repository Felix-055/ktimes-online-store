(() => {
  const API_BASE_URL = (window.KTIMES_API_BASE_URL ||
    `${window.location.protocol}//${window.location.hostname}:5000`).replace(/\/+$/, '');
  const TOKEN_KEY = 'ktimes_admin_token';
  const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const loginPanel = document.getElementById('loginPanel');
  const dashboard = document.getElementById('dashboard');
  const loginForm = document.getElementById('loginForm');
  const productForm = document.getElementById('productForm');
  const loginStatus = document.getElementById('loginStatus');
  const formStatus = document.getElementById('formStatus');
  const catalogueStatus = document.getElementById('catalogueStatus');
  const dashboardStatus = document.getElementById('dashboardStatus');
  const taxonomyStatus = document.getElementById('taxonomyStatus');
  const productList = document.getElementById('productList');
  const imageInput = document.getElementById('productImage');
  const imagePreview = document.getElementById('imagePreview');
  const imagePreviewWrap = document.getElementById('imagePreviewWrap');
  let token = sessionStorage.getItem(TOKEN_KEY) || '';
  let products = [];
  let taxonomy = { categories: [], types: [] };
  let editingProduct = null;
  let imagePreviewUrl = '';

  function setStatus(element, message, type) {
    element.textContent = message || '';
    element.classList.toggle('is-error', type === 'error');
    element.classList.toggle('is-success', type === 'success');
  }

  async function request(endpoint, options) {
    const requestOptions = Object.assign({ headers: {} }, options || {});
    requestOptions.headers = Object.assign({}, requestOptions.headers);
    if (token) requestOptions.headers.Authorization = `Bearer ${token}`;
    if (requestOptions.body && typeof requestOptions.body !== 'string') {
      requestOptions.headers['Content-Type'] = 'application/json';
      requestOptions.body = JSON.stringify(requestOptions.body);
    }

    let response;
    try {
      response = await fetch(`${API_BASE_URL}${endpoint}`, requestOptions);
    } catch (error) {
      throw new Error(`Cannot reach the backend at ${API_BASE_URL}. Start the backend server from the workspace root.`);
    }
    const responseText = await response.text();
    let result;
    try {
      result = responseText ? JSON.parse(responseText) : {};
    } catch (error) {
      throw new Error(`The store API returned an unreadable response (${response.status}).`);
    }
    if (!response.ok) {
      const requestError = new Error(result.message || `Request failed (${response.status}).`);
      requestError.status = response.status;
      if (response.status === 401 && endpoint !== '/api/admin/login') {
        token = '';
        sessionStorage.removeItem(TOKEN_KEY);
        showLogin();
        setStatus(loginStatus, 'Your admin session expired. Please sign in again.', 'error');
      }
      throw requestError;
    }
    return result;
  }

  function showDashboard() {
    loginPanel.hidden = true;
    dashboard.hidden = false;
    document.getElementById('logoutButton').hidden = false;
  }

  function showLogin() {
    loginPanel.hidden = false;
    dashboard.hidden = true;
    document.getElementById('logoutButton').hidden = true;
  }

  function revokePreviewUrl() {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    imagePreviewUrl = '';
  }

  function showImagePreview(src, label) {
    imagePreview.src = src;
    document.getElementById('imagePreviewLabel').textContent = label;
    imagePreviewWrap.hidden = false;
  }

  function formatPrice(price) {
    return `GH₵ ${Number(price).toFixed(2)}`;
  }

  function addSelectOptions(select, items, placeholder, selectedValue) {
    const options = [new Option(placeholder, '')];
    items.forEach(item => options.push(new Option(item.name, item.slug)));
    select.replaceChildren(...options);
    if (items.some(item => item.slug === selectedValue)) select.value = selectedValue;
  }

  function refreshSubcategoryOptions(selectedValue) {
    const categorySlug = document.getElementById('productCategory').value;
    const category = taxonomy.categories.find(entry => entry.slug === categorySlug);
    addSelectOptions(
      document.getElementById('productDepartment'),
      category ? category.subcategories : [],
      category ? 'Select a subcategory' : 'Select a category first',
      selectedValue
    );
  }

  function makeDeleteButton(label, onClick) {
    const button = document.createElement('button');
    button.className = 'admin-taxonomy-delete';
    button.type = 'button';
    button.textContent = 'Delete';
    button.setAttribute('aria-label', `Delete ${label}`);
    button.addEventListener('click', onClick);
    return button;
  }

  async function deleteTaxonomyItem(label, endpoint) {
    if (!window.confirm(`Delete "${label}"? Items used by products cannot be deleted.`)) return;
    try {
      await request(endpoint, { method: 'DELETE' });
      await loadTaxonomy();
      setStatus(taxonomyStatus, `${label} deleted.`, 'success');
    } catch (error) {
      setStatus(taxonomyStatus, error.message, 'error');
    }
  }

  function renderTaxonomy() {
    const selectedCategory = document.getElementById('productCategory').value;
    const selectedType = document.getElementById('productType').value;
    addSelectOptions(
      document.getElementById('productCategory'),
      taxonomy.categories,
      'Select a category',
      selectedCategory
    );
    refreshSubcategoryOptions();
    addSelectOptions(
      document.getElementById('productType'),
      taxonomy.types,
      'Select a product kind',
      selectedType
    );
    const parentCategory = document.getElementById('parentCategory');
    const selectedParent = parentCategory.value;
    addSelectOptions(parentCategory, taxonomy.categories, 'Select a category', selectedParent);

    const list = document.getElementById('taxonomyList');
    list.replaceChildren();
    if (!taxonomy.categories.length && !taxonomy.types.length) {
      const empty = document.createElement('p');
      empty.className = 'admin-empty';
      empty.textContent = 'Create a category and product kind to start organizing your catalogue.';
      list.appendChild(empty);
      return;
    }

    taxonomy.categories.forEach(category => {
      const group = document.createElement('section');
      group.className = 'admin-taxonomy-group';
      const heading = document.createElement('div');
      heading.className = 'admin-taxonomy-group-heading';
      const label = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = category.name;
      const slug = document.createElement('small');
      slug.textContent = category.slug;
      label.append(name, slug);
      heading.append(label, makeDeleteButton(category.name, () => {
        deleteTaxonomyItem(category.name, `/api/admin/categories/${encodeURIComponent(category.slug)}`);
      }));
      group.appendChild(heading);

      const subcategories = document.createElement('div');
      subcategories.className = 'admin-taxonomy-chips';
      category.subcategories.forEach(subcategory => {
        const chip = document.createElement('span');
        chip.className = 'admin-taxonomy-chip';
        const chipName = document.createElement('span');
        chipName.textContent = subcategory.name;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `Delete ${subcategory.name} subcategory`);
        remove.addEventListener('click', () => {
          deleteTaxonomyItem(
            `${category.name} / ${subcategory.name}`,
            `/api/admin/categories/${encodeURIComponent(category.slug)}/subcategories/${encodeURIComponent(subcategory.slug)}`
          );
        });
        chip.append(chipName, remove);
        subcategories.appendChild(chip);
      });
      if (!category.subcategories.length) {
        const none = document.createElement('small');
        none.className = 'admin-taxonomy-muted';
        none.textContent = 'No subcategories yet';
        subcategories.appendChild(none);
      }
      group.appendChild(subcategories);
      list.appendChild(group);
    });

    if (taxonomy.types.length) {
      const group = document.createElement('section');
      group.className = 'admin-taxonomy-group';
      const title = document.createElement('h3');
      title.textContent = 'Product kinds';
      group.appendChild(title);
      const kinds = document.createElement('div');
      kinds.className = 'admin-taxonomy-chips';
      taxonomy.types.forEach(type => {
        const chip = document.createElement('span');
        chip.className = 'admin-taxonomy-chip';
        const name = document.createElement('span');
        name.textContent = type.name;
        chip.append(name, makeDeleteButton(type.name, () => {
          deleteTaxonomyItem(type.name, `/api/admin/product-types/${encodeURIComponent(type.slug)}`);
        }));
        kinds.appendChild(chip);
      });
      group.appendChild(kinds);
      list.appendChild(group);
    }
  }

  async function loadTaxonomy() {
    setStatus(taxonomyStatus, 'Loading category management…');
    const result = await request('/api/admin/categories');
    if (!Array.isArray(result.data) || !Array.isArray(result.types)) {
      throw new Error('The API returned invalid category management data.');
    }
    taxonomy = { categories: result.data, types: result.types };
    renderTaxonomy();
    setStatus(taxonomyStatus, 'Category management is up to date.', 'success');
  }

  async function submitTaxonomyForm(event, endpoint, getBody, form, successMessage) {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus(taxonomyStatus, 'Saving store structure…');
    try {
      await request(endpoint, { method: 'POST', body: getBody() });
      form.reset();
      await loadTaxonomy();
      setStatus(taxonomyStatus, successMessage, 'success');
    } catch (error) {
      setStatus(taxonomyStatus, error.message, 'error');
    } finally {
      button.disabled = false;
    }
  }

  function renderProducts() {
    const search = document.getElementById('productSearch').value.trim().toLowerCase();
    const filteredProducts = products.filter(product =>
      `${product.name} ${product.category}`.toLowerCase().includes(search)
    );
    document.getElementById('productCount').textContent = products.length;
    productList.replaceChildren();

    if (!filteredProducts.length) {
      const emptyState = document.createElement('p');
      emptyState.className = 'admin-empty';
      emptyState.textContent = search ? 'No products match that search.' : 'No products have been added yet.';
      productList.appendChild(emptyState);
      return;
    }

    filteredProducts.forEach(product => {
      const row = document.createElement('article');
      row.className = 'admin-product-row';

      const image = document.createElement('img');
      image.src = product.image;
      image.alt = product.name;
      image.loading = 'lazy';
      image.onerror = () => { image.hidden = true; };

      const info = document.createElement('div');
      info.className = 'admin-product-info';
      const name = document.createElement('strong');
      name.textContent = product.name;
      const category = document.createElement('span');
      category.textContent = `${product.category} · ${product.stock} in stock`;
      const price = document.createElement('b');
      price.textContent = formatPrice(product.price);
      info.append(name, category, price);

      const actions = document.createElement('div');
      actions.className = 'admin-product-actions';
      const editButton = document.createElement('button');
      editButton.className = 'admin-icon-button';
      editButton.type = 'button';
      editButton.title = `Edit ${product.name}`;
      editButton.setAttribute('aria-label', `Edit ${product.name}`);
      editButton.innerHTML = '<i class="fas fa-pen" aria-hidden="true"></i>';
      editButton.addEventListener('click', () => editProduct(product.id));

      const deleteButton = document.createElement('button');
      deleteButton.className = 'admin-icon-button is-danger';
      deleteButton.type = 'button';
      deleteButton.title = `Delete ${product.name}`;
      deleteButton.setAttribute('aria-label', `Delete ${product.name}`);
      deleteButton.innerHTML = '<i class="fas fa-trash" aria-hidden="true"></i>';
      deleteButton.addEventListener('click', () => deleteProduct(product));

      actions.append(editButton, deleteButton);
      row.append(image, info, actions);
      productList.appendChild(row);
    });
  }

  async function loadProducts() {
    setStatus(catalogueStatus, 'Loading catalogue…');
    try {
      const result = await request('/api/admin/products');
      if (!Array.isArray(result.data)) throw new Error('The API returned an invalid product list.');
      products = result.data;
      renderProducts();
      setStatus(catalogueStatus, `${products.length} products loaded.`, 'success');
    } catch (error) {
      setStatus(catalogueStatus, error.message, 'error');
      if (error.status === 401) {
        token = '';
        sessionStorage.removeItem(TOKEN_KEY);
        showLogin();
        setStatus(loginStatus, error.message, 'error');
      }
    }
  }

  function editProduct(id) {
    editingProduct = products.find(product => product.id === id) || null;
    if (!editingProduct) return;

    document.getElementById('productId').value = editingProduct.id;
    document.getElementById('productName').value = editingProduct.name || '';
    document.getElementById('productPrice').value = editingProduct.price;
    document.getElementById('productOrig').value = editingProduct.orig == null ? '' : editingProduct.orig;
    document.getElementById('productStock').value = editingProduct.stock;
    document.getElementById('productCategory').value = editingProduct.category || '';
    refreshSubcategoryOptions(editingProduct.sub || '');
    document.getElementById('productDepartment').value = editingProduct.sub || '';
    document.getElementById('productType').value = editingProduct.type || 'clothing';
    document.getElementById('productBadge').value = editingProduct.badge || '';
    document.getElementById('productPromo').value = editingProduct.promo || '';
    document.getElementById('productDescription').value = editingProduct.description || '';
    document.getElementById('productSizes').value = (editingProduct.sizes || []).join(', ');
    document.getElementById('productColors').value = (editingProduct.colors || [])
      .map(color => `${color.name} | ${color.hex}`).join('\n');
    document.getElementById('formHeading').textContent = 'Edit product';
    document.getElementById('saveProductButton').textContent = 'Update product';
    document.getElementById('imageRequired').hidden = true;
    imageInput.value = '';
    revokePreviewUrl();
    showImagePreview(editingProduct.image, 'Current product image · choose a new file to replace it');
    setStatus(formStatus, '');
    document.getElementById('productForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetProductForm() {
    editingProduct = null;
    productForm.reset();
    document.getElementById('productId').value = '';
    document.getElementById('productStock').value = '0';
    document.getElementById('formHeading').textContent = 'Add a product';
    document.getElementById('saveProductButton').textContent = 'Save product';
    document.getElementById('imageRequired').hidden = false;
    imageInput.value = '';
    revokePreviewUrl();
    imagePreviewWrap.hidden = true;
    setStatus(formStatus, '');
  }

  function parseColors(value) {
    return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
      const separator = line.indexOf('|');
      if (separator < 0) throw new Error('Enter each color as a name followed by | and a hex value.');
      return {
        name: line.slice(0, separator).trim(),
        hex: line.slice(separator + 1).trim()
      };
    });
  }

  function readImage(file) {
    if (!file) return Promise.resolve('');
    if (file.size > MAX_IMAGE_BYTES) return Promise.reject(new Error('Choose an image that is 5 MB or smaller.'));
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
      return Promise.reject(new Error('Choose a JPG, PNG, WebP or AVIF image.'));
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.readAsDataURL(file);
    });
  }

  function slugify(value) {
    return value.trim().toLowerCase().replace(/[\s_]+/g, '-');
  }

  async function saveProduct(event) {
    event.preventDefault();
    const saveButton = document.getElementById('saveProductButton');
    saveButton.disabled = true;
    setStatus(formStatus, 'Saving product…');

    try {
      const selectedFile = imageInput.files[0];
      if (!editingProduct && !selectedFile) throw new Error('Choose a product image before saving.');
      const payload = {
        name: document.getElementById('productName').value.trim(),
        price: document.getElementById('productPrice').value,
        orig: document.getElementById('productOrig').value,
        stock: document.getElementById('productStock').value,
        category: document.getElementById('productCategory').value,
        sub: document.getElementById('productDepartment').value,
        type: document.getElementById('productType').value,
        badge: document.getElementById('productBadge').value.trim(),
        promo: document.getElementById('productPromo').value.trim(),
        description: document.getElementById('productDescription').value.trim(),
        sizes: document.getElementById('productSizes').value.split(/[,\n]/).map(size => size.trim()).filter(Boolean),
        colors: parseColors(document.getElementById('productColors').value)
      };
      const imageData = await readImage(selectedFile);
      if (imageData) payload.imageData = imageData;

      const productId = document.getElementById('productId').value;
      const result = await request(
        productId ? `/api/admin/products/${encodeURIComponent(productId)}` : '/api/admin/products',
        { method: productId ? 'PUT' : 'POST', body: payload }
      );
      if (!result.success) throw new Error('The API did not confirm the product save.');

      resetProductForm();
      await loadProducts();
      setStatus(dashboardStatus, `${result.data.name} saved successfully.`, 'success');
    } catch (error) {
      setStatus(formStatus, error.message, 'error');
    } finally {
      saveButton.disabled = false;
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm(`Delete "${product.name}" from the catalogue?`)) return;
    try {
      await request(`/api/admin/products/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      if (editingProduct && editingProduct.id === product.id) resetProductForm();
      await loadProducts();
      setStatus(dashboardStatus, `${product.name} deleted.`, 'success');
    } catch (error) {
      setStatus(dashboardStatus, error.message, 'error');
    }
  }

  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus(loginStatus, 'Signing in…');
    try {
      const result = await request('/api/admin/login', {
        method: 'POST',
        body: { password: document.getElementById('adminPassword').value }
      });
      if (!result.success || !result.token) throw new Error('The API did not create an admin session.');
      token = result.token;
      sessionStorage.setItem(TOKEN_KEY, token);
      document.getElementById('adminPassword').value = '';
      showDashboard();
      await loadTaxonomy();
      await loadProducts();
    } catch (error) {
      setStatus(loginStatus, error.message, 'error');
    } finally {
      button.disabled = false;
    }
  });

  productForm.addEventListener('submit', saveProduct);
  document.getElementById('productCategory').addEventListener('change', () => refreshSubcategoryOptions());
  document.getElementById('categoryForm').addEventListener('submit', event => {
    const form = event.currentTarget;
    submitTaxonomyForm(
      event,
      '/api/admin/categories',
      () => ({ name: document.getElementById('newCategoryName').value.trim() }),
      form,
      'Category added.'
    );
  });
  document.getElementById('subcategoryForm').addEventListener('submit', event => {
    const form = event.currentTarget;
    const category = document.getElementById('parentCategory').value;
    submitTaxonomyForm(
      event,
      `/api/admin/categories/${encodeURIComponent(category)}/subcategories`,
      () => ({ name: document.getElementById('newSubcategoryName').value.trim() }),
      form,
      'Subcategory added.'
    );
  });
  document.getElementById('productKindForm').addEventListener('submit', event => {
    const form = event.currentTarget;
    submitTaxonomyForm(
      event,
      '/api/admin/product-types',
      () => ({ name: document.getElementById('newProductKind').value.trim() }),
      form,
      'Product kind added.'
    );
  });
  document.getElementById('resetFormButton').addEventListener('click', resetProductForm);
  document.getElementById('productSearch').addEventListener('input', renderProducts);
  imageInput.addEventListener('change', () => {
    const file = imageInput.files[0];
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      imageInput.value = '';
      setStatus(formStatus, 'Choose an image that is 5 MB or smaller.', 'error');
      return;
    }
    revokePreviewUrl();
    imagePreviewUrl = URL.createObjectURL(file);
    showImagePreview(imagePreviewUrl, file.name);
    setStatus(formStatus, '');
  });

  document.getElementById('logoutButton').addEventListener('click', async () => {
    try {
      await request('/api/admin/logout', { method: 'POST' });
    } catch (error) {
      setStatus(loginStatus, `Signed out on this device, but the API could not confirm logout: ${error.message}`, 'error');
    } finally {
      token = '';
      sessionStorage.removeItem(TOKEN_KEY);
      resetProductForm();
      showLogin();
    }
  });

  if (token) {
    request('/api/admin/session')
      .then(() => {
        showDashboard();
        return loadTaxonomy();
      })
      .then(loadProducts)
      .catch(error => {
        token = '';
        sessionStorage.removeItem(TOKEN_KEY);
        showLogin();
        if (error.status !== 401) setStatus(loginStatus, error.message, 'error');
      });
  }
})();
