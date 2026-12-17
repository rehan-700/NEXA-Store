import { useState } from 'react';
import { Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { deleteAdminProduct, saveAdminProduct, uploadStoreImage } from '../../lib/storeService';
import { formatCurrencyINR, sanitizeImageUrl, slugify } from '../../utils/commerce';
import { getSafeErrorMessage } from '../../utils/security';
import { productSchema } from '../../utils/validation';
import { ConfirmModal } from '../ConfirmModal';
import type { Category, Product, ProductVariation } from '../../types/store';

interface AdminProductsProps {
  products: Product[];
  categories: Category[];
  onReload: () => Promise<void>;
}

export function AdminProducts({ products, categories, onReload }: AdminProductsProps) {
  const { refreshCatalog, notify } = useStore();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stock, setStock] = useState('10');
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [variations, setVariations] = useState<ProductVariation[]>([]);
  const [varName, setVarName] = useState('');
  const [varOptions, setVarOptions] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const openNew = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setPrice('');
    setOriginalPrice('');
    setCategoryId(categories[0]?.categoryId || '');
    setStock('10');
    setImages([]);
    setVariations([]);
    setIsActive(true);
    setIsFeatured(false);
    setErrorMsg('');
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.productId);
    setName(p.name);
    setSlug(p.slug);
    setDescription(p.description);
    setPrice(String(p.price));
    setOriginalPrice(p.originalPrice ? String(p.originalPrice) : '');
    const validCatId = categories.some((c) => c.categoryId === p.categoryId)
      ? p.categoryId
      : categories[0]?.categoryId || p.categoryId;
    setCategoryId(validCatId);
    setStock(String(p.stock));
    setImages(p.images || []);
    setVariations(p.variations || []);
    setIsActive(p.isActive);
    setIsFeatured(p.isFeatured);
    setErrorMsg('');
    setShowForm(true);
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const targetId = editingId || `prod_${Date.now()}`;
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, 8 - images.length)) {
        const url = await uploadStoreImage('products', targetId, file);
        uploadedUrls.push(url);
      }
      setImages((prev) => [...prev, ...uploadedUrls].slice(0, 8));
      notify('success', `Uploaded ${uploadedUrls.length} image(s).`);
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Image upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleAddImageUrl = () => {
    const safe = sanitizeImageUrl(imageUrlInput);
    if (!safe) {
      notify('error', 'Enter a valid http/https or local asset image URL.');
      return;
    }
    if (images.length >= 8) {
      notify('error', 'Maximum 8 images per product.');
      return;
    }
    setImages((prev) => [...prev, safe]);
    setImageUrlInput('');
  };

  const handleAddVariation = () => {
    const cleanName = varName.trim();
    const opts = varOptions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!cleanName || opts.length === 0) return;
    setVariations((prev) => [
      ...prev,
      { id: `var_${Date.now()}`, name: cleanName, options: opts },
    ]);
    setVarName('');
    setVarOptions('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const resolvedCategoryId =
      categories.find((c) => c.categoryId === categoryId)?.categoryId ||
      categories[0]?.categoryId ||
      '';
    const cat = categories.find((c) => c.categoryId === resolvedCategoryId);
    const rawSlug = (slug.trim() || slugify(name)).toLowerCase();
    const safeSlug =
      rawSlug.length >= 2 && /^[a-z0-9-]+$/.test(rawSlug)
        ? rawSlug
        : `prod-${Date.now().toString(36)}`;

    const parsed = productSchema.safeParse({
      name,
      slug: safeSlug,
      description,
      price: Number(price),
      ...(originalPrice.trim() ? { originalPrice: Number(originalPrice) } : {}),
      categoryId: resolvedCategoryId,
      categoryName: cat?.name || '',
      images,
      stock: Number(stock),
      variations,
      isActive,
      isFeatured,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Verify all product fields.');
      return;
    }

    setSaving(true);
    try {
      const productId = editingId || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const existingProd = editingId ? products.find((p) => p.productId === editingId) : undefined;
      await saveAdminProduct(
        {
          productId,
          ...parsed.data,
          ...(existingProd?.sellerUid
            ? {
                sellerUid: existingProd.sellerUid,
                sellerEmail: existingProd.sellerEmail,
                sellerName: existingProd.sellerName,
              }
            : {}),
        },
        !editingId,
      );
      await Promise.all([onReload(), refreshCatalog()]);
      setShowForm(false);
      notify('success', editingId ? 'Product updated.' : 'Product created.');
    } catch (err) {
      setErrorMsg(getSafeErrorMessage(err, 'Unable to save product.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (p: Product) => {
    try {
      await saveAdminProduct({ ...p, isActive: !p.isActive }, false);
      await Promise.all([onReload(), refreshCatalog()]);
      notify('success', p.isActive ? `${p.name} unpublished.` : `${p.name} published.`);
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Status update failed.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAdminProduct(deleteTarget.productId);
      await Promise.all([onReload(), refreshCatalog()]);
      notify('success', 'Product deleted.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Unable to delete product.'));
    } finally {
      setDeleteTarget(null);
    }
  };

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || (p.categoryName || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-zinc-900">
          My Products ({products.length})
        </h2>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search my products..."
            className="w-full sm:w-56 px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
          />
          <button
            type="button"
            disabled={categories.length === 0}
            onClick={openNew}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {categories.length === 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
          Create at least one Category before adding products.
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
          <h3 className="font-display text-base font-semibold text-zinc-900">
            {editingId ? 'Edit Product' : 'New Product'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Product Title *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editingId) setSlug(slugify(e.target.value));
                }}
                required
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">URL Slug *</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Selling Price (INR) *</label>
              <input
                type="number"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Original Price (Optional)</label>
              <input
                type="number"
                step="0.01"
                value={originalPrice}
                onChange={(e) => setOriginalPrice(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Category *</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg bg-white"
              >
                {categories.map((c) => (
                  <option key={c.categoryId} value={c.categoryId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Stock Quantity *</label>
              <input
                type="number"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 mb-1">Description *</label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          {/* Multi-Image Manager */}
          <div className="space-y-3 pt-2 border-t border-zinc-100">
            <label className="block text-xs font-medium text-zinc-700">
              Product Images ({images.length}/8)
            </label>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-zinc-200 rounded-lg cursor-pointer hover:bg-zinc-50">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Images'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleUploadFiles}
                />
              </label>
              <div className="flex gap-2 flex-1 min-w-[220px]">
                <input
                  type="text"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Or paste image URL..."
                  className="flex-1 px-3 py-2 text-xs border border-zinc-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="px-3 py-2 text-xs font-medium border border-zinc-200 rounded-lg hover:bg-zinc-50"
                >
                  Add URL
                </button>
              </div>
            </div>
            {images.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {images.map((img, i) => (
                  <div key={`${img}-${i}`} className="relative w-20 h-20 rounded-lg overflow-hidden border border-zinc-200">
                    <img src={img} alt="Preview" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label="Remove image"
                      className="absolute top-1 right-1 p-0.5 bg-zinc-900/75 text-white rounded"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Variations Editor */}
          <div className="space-y-3 pt-2 border-t border-zinc-100">
            <label className="block text-xs font-medium text-zinc-700">
              Variations (Optional, e.g. Finish: Black, Silver)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={varName}
                onChange={(e) => setVarName(e.target.value)}
                placeholder="Attribute (e.g. Finish)"
                className="w-full sm:w-40 px-3 py-2 text-xs border border-zinc-200 rounded-lg"
              />
              <input
                type="text"
                value={varOptions}
                onChange={(e) => setVarOptions(e.target.value)}
                placeholder="Comma-separated options (e.g. Black, Silver)"
                className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-zinc-200 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddVariation}
                className="px-3 py-2 text-xs font-medium border border-zinc-200 rounded-lg hover:bg-zinc-50 whitespace-nowrap shrink-0"
              >
                Add Variation
              </button>
            </div>
            {variations.length > 0 && (
              <div className="space-y-1.5">
                {variations.map((v, idx) => (
                  <div key={v.id} className="flex items-center justify-between text-xs bg-zinc-50 px-3 py-2 rounded-lg">
                    <span>
                      <strong>{v.name}:</strong> {v.options.join(', ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVariations((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-6 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-zinc-300 text-blue-600"
              />
              <span>Published (Active on storefront)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="rounded border-zinc-300 text-blue-600"
              />
              <span>Featured on homepage</span>
            </label>
          </div>

          {errorMsg && (
            <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg break-words overflow-hidden">
              {errorMsg}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Product'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium border border-zinc-200 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">No products found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Price</th>
                  <th className="px-5 py-3 font-medium">Stock</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filtered.map((p) => {
                  const img = sanitizeImageUrl(p.images?.[0]);
                  return (
                    <tr key={p.productId} className="hover:bg-zinc-50/70">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-md bg-zinc-100 overflow-hidden shrink-0">
                            {img ? <img src={img} alt={p.name} className="w-full h-full object-cover" /> : null}
                          </div>
                          <div>
                            <p className="font-medium text-zinc-900">{p.name}</p>
                            {p.isFeatured && (
                              <span className="text-[11px] text-blue-600 font-medium">Featured</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-xs text-zinc-600">{p.categoryName || p.categoryId}</td>
                      <td className="px-5 py-3 font-medium text-zinc-900 tabular-nums">
                        {formatCurrencyINR(p.price)}
                      </td>
                      <td className="px-5 py-3 text-xs tabular-nums">{p.stock}</td>
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(p)}
                          className={`text-xs font-medium underline underline-offset-2 ${
                            p.isActive ? 'text-emerald-700' : 'text-zinc-500'
                          }`}
                        >
                          {p.isActive ? 'Published' : 'Archived'}
                        </button>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label={`Edit ${p.name}`}
                            className="p-1.5 border border-zinc-200 rounded-lg text-zinc-600 hover:text-zinc-900"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            aria-label={`Delete ${p.name}`}
                            className="p-1.5 border border-zinc-200 rounded-lg text-zinc-600 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Product"
        description={`Permanently remove "${deleteTarget?.name}" from Firestore? Historical orders keep immutable product snapshots.`}
        confirmLabel="Delete Product"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
