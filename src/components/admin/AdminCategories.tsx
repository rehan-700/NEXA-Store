import { useState } from 'react';
import { Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import {
  deleteAdminCategory,
  saveAdminCategory,
  uploadStoreImage,
} from '../../lib/storeService';
import { sanitizeImageUrl, slugify } from '../../utils/commerce';
import { getSafeErrorMessage } from '../../utils/security';
import { categorySchema } from '../../utils/validation';
import { ConfirmModal } from '../ConfirmModal';
import type { Category, Product } from '../../types/store';

interface AdminCategoriesProps {
  categories: Category[];
  products: Product[];
  onReload: () => Promise<void>;
}

export function AdminCategories({ categories, products, onReload }: AdminCategoriesProps) {
  const { user, isOwner } = useAuth();
  const { refreshCatalog, notify } = useStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setImage('');
    setIsActive(true);
    setSortOrder(categories.length + 1);
    setErrorMsg('');
  };

  const openNew = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (cat: Category) => {
    setEditingId(cat.categoryId);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description || '');
    setImage(cat.image || '');
    setIsActive(cat.isActive);
    setSortOrder(cat.sortOrder ?? 0);
    setErrorMsg('');
    setShowForm(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const targetId = editingId || `cat_${Date.now()}`;
      const url = await uploadStoreImage('categories', targetId, file);
      setImage(url);
      notify('success', 'Category image uploaded.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const rawSlug = (slug.trim() || slugify(name)).toLowerCase();
    const computedSlug =
      rawSlug.length >= 2 && /^[a-z0-9-]+$/.test(rawSlug)
        ? rawSlug
        : `cat-${Date.now().toString(36)}`;
    const parsed = categorySchema.safeParse({
      name,
      slug: computedSlug,
      description,
      image,
      isActive,
      sortOrder: Number.isFinite(Number(sortOrder)) ? Math.max(0, Math.round(Number(sortOrder))) : 0,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check category inputs.');
      return;
    }

    setSaving(true);
    try {
      const categoryId = editingId || `cat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await saveAdminCategory(
        {
          categoryId,
          ...parsed.data,
        },
        !editingId,
      );
      await Promise.all([onReload(), refreshCatalog()]);
      setShowForm(false);
      resetForm();
      notify('success', editingId ? 'Category updated.' : 'Category created.');
    } catch (err) {
      setErrorMsg(getSafeErrorMessage(err, 'Unable to save category.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const linkedCount = products.filter((p) => p.categoryId === deleteTarget.categoryId).length;
    if (linkedCount > 0) {
      notify(
        'error',
        `Cannot delete "${deleteTarget.name}" while ${linkedCount} product(s) reference it. Reassign or delete those products first.`,
      );
      setDeleteTarget(null);
      return;
    }

    try {
      await deleteAdminCategory(deleteTarget.categoryId);
      await Promise.all([onReload(), refreshCatalog()]);
      notify('success', 'Category deleted.');
    } catch (err) {
      notify('error', getSafeErrorMessage(err, 'Unable to delete category.'));
    } finally {
      setDeleteTarget(null);
    }
  };

  const canManageCategory = (cat: Category) => isOwner || cat.createdByUid === user?.uid;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-zinc-900">
          Categories ({categories.length})
        </h2>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Category</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-zinc-900">
            {editingId ? 'Edit Category' : 'New Category'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Category Name *</label>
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
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Image URL or Upload
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={image}
                  onChange={(e) => setImage(e.target.value)}
                  placeholder="https://... or /src/assets/..."
                  className="flex-1 px-3 py-2 text-sm border border-zinc-200 rounded-lg"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-200 rounded-lg cursor-pointer hover:bg-zinc-50">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? '...' : 'Upload'}</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Sort Order</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-zinc-300 text-blue-600"
            />
            <span>Category visible on storefront</span>
          </label>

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
              {saving ? 'Saving...' : 'Save Category'}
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

      <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-200">
        {categories.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">No categories created yet.</div>
        ) : (
          categories.map((cat) => {
            const count = products.filter((p) => p.categoryId === cat.categoryId).length;
            const img = sanitizeImageUrl(cat.image);
            return (
              <div key={cat.categoryId} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-lg bg-zinc-100 overflow-hidden shrink-0">
                    {img ? <img src={img} alt={cat.name} className="w-full h-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-zinc-900">
                      {cat.name}{' '}
                      <span className="text-xs font-normal text-zinc-500">
                        · {cat.isActive ? 'Visible' : 'Hidden'} · {count} product(s)
                      </span>
                    </p>
                    <p className="text-xs text-zinc-500 truncate">{cat.description || cat.slug}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {canManageCategory(cat) ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(cat)}
                        aria-label={`Edit category ${cat.name}`}
                        className="p-2 text-zinc-500 hover:text-zinc-900 border border-zinc-200 rounded-lg"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(cat)}
                        aria-label={`Delete category ${cat.name}`}
                        className="p-2 text-zinc-500 hover:text-red-600 border border-zinc-200 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] font-medium text-zinc-400">Store Category</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Category"
        description={`Delete "${deleteTarget?.name}"? Deletion is blocked if products are still assigned to this category.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
