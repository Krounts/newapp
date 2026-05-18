import { useEffect, useMemo, useState } from 'react'
import { useAppSelector } from '../../app/hooks'
import { wsRequest } from '../../shared/http/prestashopWebserviceClient'
import { extractItemsFromList, getFirstLanguageText } from '../../shared/http/prestashopResources'
import { addStockMovement } from '../../shared/stock/stockMovements'

type ProductItem = {
  id: number
  name: string
  reference: string
  active: boolean
}

type StockItem = {
  id: number
  idProductAttribute: number
  quantity: number
  idShop: number
  idShopGroup: number
}

type CombinationItem = {
  id: number
  valueIds: number[]
}

type OptionValueItem = {
  id: number
  name: string
}

function nodeText(value: any): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object') {
    if (typeof value['#text'] === 'string' || typeof value['#text'] === 'number') return String(value['#text'])
    if (typeof value[''] === 'string' || typeof value[''] === 'number') return String(value[''])
  }
  return ''
}

function parseProducts(xml: string): ProductItem[] {
  return extractItemsFromList(xml, 'products', 'product', (item: any) => {
    const id = Number(item?.['@_id'] ?? item?.id)
    if (!Number.isFinite(id)) return null
    return {
      id,
      name: getFirstLanguageText(item?.name) || nodeText(item?.name) || '(sans nom)',
      reference: nodeText(item?.reference),
      active: nodeText(item?.active) === '1',
    }
  })
}

function parseStock(xml: string): StockItem[] {
  return extractItemsFromList(xml, 'stock_availables', 'stock_available', (item: any) => {
    const id = Number(item?.['@_id'] ?? item?.id)
    const idProductAttribute = Number(nodeText(item?.id_product_attribute) || 0)
    const quantity = Number(nodeText(item?.quantity) || 0)
    const idShop = Number(nodeText(item?.id_shop) || 0)
    const idShopGroup = Number(nodeText(item?.id_shop_group) || 0)
    if (!Number.isFinite(id)) return null
    return {
      id,
      idProductAttribute: Number.isFinite(idProductAttribute) ? idProductAttribute : 0,
      quantity: Number.isFinite(quantity) ? quantity : 0,
      idShop: Number.isFinite(idShop) ? idShop : 1,
      idShopGroup: Number.isFinite(idShopGroup) ? idShopGroup : 1,
    }
  })
}

function parseCombinations(xml: string): CombinationItem[] {
  return extractItemsFromList(xml, 'combinations', 'combination', (item: any) => {
    const id = Number(item?.['@_id'] ?? item?.id)
    if (!Number.isFinite(id)) return null
    const valuesNode = item?.associations?.product_option_values?.product_option_value
    const valuesArray = Array.isArray(valuesNode) ? valuesNode : valuesNode ? [valuesNode] : []
    const valueIds = valuesArray
      .map((value: any) => Number(value?.['@_id'] ?? value?.id))
      .filter((valueId: number) => Number.isFinite(valueId))
    return {
      id,
      valueIds,
    }
  })
}

function parseOptionValues(xml: string): OptionValueItem[] {
  return extractItemsFromList(xml, 'product_option_values', 'product_option_value', (item: any) => {
    const id = Number(item?.['@_id'] ?? item?.id)
    if (!Number.isFinite(id)) return null
    return {
      id,
      name: getFirstLanguageText(item?.name) || nodeText(item?.name) || `Valeur ${id}`,
    }
  })
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function buildStockXml(
  productId: number,
  idProductAttribute: number,
  quantity: number,
  idShop = 1,
  idShopGroup = 1,
  stockId?: number,
): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<prestashop>
  <stock_available>
    ${stockId !== undefined ? `<id>${stockId}</id>` : ''}
    <id_product>${productId}</id_product>
    <id_product_attribute>${idProductAttribute}</id_product_attribute>
    <id_shop>${idShop}</id_shop>
    <id_shop_group>${idShopGroup}</id_shop_group>
    <quantity>${quantity}</quantity>
    <depends_on_stock>0</depends_on_stock>
    <out_of_stock>2</out_of_stock>
  </stock_available>
</prestashop>
`
}

export default function StockPage() {
  const wsConfig = useAppSelector((s) => s.auth.wsConfig)
  const [products, setProducts] = useState<ProductItem[]>([])
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null)
  const [stockRows, setStockRows] = useState<StockItem[]>([])
  const [combinations, setCombinations] = useState<CombinationItem[]>([])
  const [optionValues, setOptionValues] = useState<OptionValueItem[]>([])
  const [query, setQuery] = useState('')
  const [selectedStockKey, setSelectedStockKey] = useState('0')
  const [addQty, setAddQty] = useState(1)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [logs, setLogs] = useState<string[]>([])

  const filteredProducts = useMemo(() => {
    const q = normalize(query)
    if (!q) return products.slice(0, 100)
    return products.filter((product) => {
      const haystack = normalize(`${product.reference} ${product.name} ${product.id}`)
      return haystack.includes(q)
    })
  }, [products, query])

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId) ?? null,
    [products, selectedProductId],
  )

  const hasVariants = combinations.length > 0
  const comboById = useMemo(() => new Map(combinations.map((combo) => [combo.id, combo])), [combinations])
  const optionValueById = useMemo(() => new Map(optionValues.map((value) => [value.id, value])), [optionValues])

  function buildVariantLabel(combo: CombinationItem | undefined, fallbackId: number): string {
    if (!combo) return `Variante ${fallbackId}`
    const names = combo.valueIds
      .map((valueId) => optionValueById.get(valueId)?.name)
      .filter((name): name is string => Boolean(name && name.trim()))
    if (names.length > 0) return names.join(' / ')
    return `Variante ${fallbackId}`
  }

  const stockOptions = useMemo(() => {
    return stockRows
      .filter((row) => !hasVariants || row.idProductAttribute !== 0)
      .map((row) => ({
        key: String(row.idProductAttribute),
        label:
          row.idProductAttribute === 0
            ? `Stock principal (${row.quantity})`
            : `${buildVariantLabel(comboById.get(row.idProductAttribute), row.idProductAttribute)} (${row.quantity})`,
      }))
  }, [comboById, hasVariants, optionValueById, stockRows])

  async function loadProducts() {
    if (!wsConfig) return
    setLoading(true)
    setError(null)

    try {
      const res = await wsRequest(wsConfig, {
        method: 'GET',
        path: 'products',
        query: {
          display: '[id,name,reference,active]',
          limit: '0,1000',
        },
      })

      if (!res.ok) {
        setError(`Impossible de charger les produits (HTTP ${res.status}).`)
        return
      }

      setProducts(parseProducts(res.xml))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setLoading(false)
    }
  }

  async function loadProductDetails(productId: number) {
    if (!wsConfig) return

    const [stockRes, comboRes, optionValuesRes] = await Promise.all([
      wsRequest(wsConfig, {
        method: 'GET',
        path: 'stock_availables',
        query: {
          display: '[id,quantity,id_product_attribute,id_shop,id_shop_group]',
          'filter[id_product]': `[${productId}]`,
          limit: '0,200',
        },
      }),
      wsRequest(wsConfig, {
        method: 'GET',
        path: 'combinations',
        query: {
          display: 'full',
          'filter[id_product]': `[${productId}]`,
          limit: '0,200',
        },
      }),
      wsRequest(wsConfig, {
        method: 'GET',
        path: 'product_option_values',
        query: {
          display: '[id,name,id_attribute_group]',
          limit: '0,500',
        },
      }),
    ])

    if (stockRes.ok) {
      const rows = parseStock(stockRes.xml)
      setStockRows(rows)
      const defaultRow = rows.find((row) => row.idProductAttribute !== 0) ?? rows.find((row) => row.idProductAttribute === 0) ?? rows[0] ?? null
      setSelectedStockKey(defaultRow ? String(defaultRow.idProductAttribute) : '0')
    } else {
      setStockRows([])
      setSelectedStockKey('0')
    }

    if (comboRes.ok) setCombinations(parseCombinations(comboRes.xml))
    else setCombinations([])

    if (optionValuesRes.ok) setOptionValues(parseOptionValues(optionValuesRes.xml))
    else setOptionValues([])
  }

  async function handleSelectProduct(product: ProductItem) {
    setSelectedProductId(product.id)
    setDone(false)
    setError(null)
    setLogs([])
    await loadProductDetails(product.id)
  }

  async function handleAddStock() {
    if (!wsConfig || !selectedProduct) return
    if (!Number.isFinite(addQty) || addQty <= 0) {
      setError('La quantite doit etre positive.')
      return
    }

    setSaving(true)
    setDone(false)
    setError(null)
    setLogs([])

    try {
      const idProductAttribute = Number(selectedStockKey)
      const currentRow = stockRows.find((row) => row.idProductAttribute === idProductAttribute)
      const currentQty = currentRow?.quantity ?? 0
      const idShop = currentRow?.idShop ?? 1
      const idShopGroup = currentRow?.idShopGroup ?? 1
      const nextQty = currentQty + addQty

      if (currentRow) {
        const updateRes = await wsRequest(wsConfig, {
          method: 'PUT',
          path: `stock_availables/${currentRow.id}`,
          xmlBody: buildStockXml(selectedProduct.id, idProductAttribute, nextQty, idShop, idShopGroup, currentRow.id),
        })

        if (!updateRes.ok) {
          setError(`Impossible de mettre a jour le stock (HTTP ${updateRes.status}).`)
          setLogs([updateRes.xml || 'Reponse vide'])
          return
        }
      } else {
        const createRes = await wsRequest(wsConfig, {
          method: 'POST',
          path: 'stock_availables',
          xmlBody: buildStockXml(selectedProduct.id, idProductAttribute, nextQty, 1, 1),
        })

        if (!createRes.ok) {
          setError(`Impossible de creer le stock (HTTP ${createRes.status}).`)
          setLogs([createRes.xml || 'Reponse vide'])
          return
        }
      }

      addStockMovement({
        productId: selectedProduct.id,
        productAttributeId: idProductAttribute,
        qty: addQty,
        type: 'entree',
        date: new Date().toISOString(),
        source: 'manual',
      })

      setLogs([
        `Produit: ${selectedProduct.reference || selectedProduct.name}`,
        `Stock ajoute: +${addQty}`,
        `Nouveau total: ${nextQty}`,
      ])
      setDone(true)
      await loadProductDetails(selectedProduct.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    loadProducts()
  }, [wsConfig])

  return (
    <div className="space-y-6 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.16),_transparent_40%),linear-gradient(180deg,_#0b1120_0%,_#0f172a_100%)] p-1 text-slate-100 sm:p-0">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border border-slate-800/80 bg-slate-900/70 px-5 py-5 shadow-sm backdrop-blur">
        <div className="space-y-1">
          <div className="inline-flex items-center rounded-full bg-emerald-400 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-900">
            Backoffice
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-100">Ajouter du stock</h2>
          <p className="max-w-2xl text-sm text-slate-400">
            Rechercher un produit, consulter son stock actuel et ajouter rapidement une quantité.
          </p>
        </div>
        <button
          type="button"
          className="rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-lg shadow-emerald-400/20 transition-all hover:-translate-y-0.5 hover:bg-emerald-300 disabled:opacity-60"
          onClick={loadProducts}
          disabled={loading}
        >
          {loading ? 'Chargement...' : 'Recharger'}
        </button>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 shadow-sm">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-3xl border border-slate-800/80 bg-slate-900 p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-100">Catalogue produits</div>
              <div className="text-xs text-slate-400">Filtre par référence, nom ou identifiant</div>
            </div>
            <div className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300">
              {filteredProducts.length} résultat(s)
            </div>
          </div>

          <div className="relative">
          <label className="text-sm font-semibold text-slate-200">Recherche produit</label>
          <input
            type="text"
            className="mt-2 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-emerald-400"
            placeholder="Reference, nom ou id"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          </div>

          <div className="mt-4 max-h-[32rem] overflow-auto rounded-2xl border border-slate-800/80 bg-slate-950/60">
            {filteredProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                className={`flex w-full items-center justify-between gap-4 border-b border-slate-800 px-4 py-4 text-left text-sm last:border-b-0 transition-colors hover:bg-slate-900/80 ${selectedProductId === product.id ? 'bg-slate-900' : 'bg-transparent'}`}
                onClick={() => handleSelectProduct(product)}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-100">{product.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="rounded-full bg-slate-900 px-2 py-0.5 ring-1 ring-slate-800">Ref: {product.reference || '—'}</span>
                    <span className="rounded-full bg-slate-900 px-2 py-0.5 ring-1 ring-slate-800">ID: {product.id}</span>
                  </div>
                </div>
                <div className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${product.active ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/30' : 'bg-rose-500/10 text-rose-200 ring-1 ring-rose-500/30'}`}>
                  {product.active ? 'Actif' : 'Inactif'}
                </div>
              </button>
            ))}
            {filteredProducts.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-400">Aucun produit trouvé.</div>
            ) : null}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-800/80 bg-slate-900 p-5 shadow-sm">
          <div className="text-sm font-semibold text-slate-100">Action stock</div>
          <div className="mt-1 text-xs text-slate-400">Ajuste le stock du produit sélectionné.</div>

          {selectedProduct ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl bg-slate-950 p-4 ring-1 ring-slate-800/80">
                <div className="text-sm font-semibold text-slate-100">{selectedProduct.name}</div>
                <div className="mt-1 text-xs text-slate-400">
                  Référence: {selectedProduct.reference || '—'} · ID: {selectedProduct.id}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-semibold text-slate-200">Stock cible</label>
                  <select
                    className="mt-2 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-emerald-400"
                    value={selectedStockKey}
                    onChange={(e) => setSelectedStockKey(e.target.value)}
                  >
                    {stockOptions.length > 0 ? (
                      stockOptions.map((option) => (
                        <option key={option.key} value={option.key}>
                          {option.label}
                        </option>
                      ))
                    ) : (
                      <option value="0">{hasVariants ? 'Aucune variante disponible' : 'Stock principal (nouveau)'}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-200">Quantité à ajouter</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    className="mt-2 w-full rounded-2xl border border-slate-800 bg-slate-950 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-emerald-400"
                    value={addQty}
                    onChange={(e) => setAddQty(Number(e.target.value))}
                  />
                </div>
              </div>

              <button
                type="button"
                className="inline-flex items-center justify-center rounded-2xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-slate-900 shadow-lg shadow-emerald-400/20 transition-all hover:-translate-y-0.5 hover:bg-emerald-300 disabled:opacity-60"
                onClick={handleAddStock}
                disabled={saving}
              >
                {saving ? 'Mise à jour...' : 'Ajouter au stock'}
              </button>

              <div className="rounded-2xl border border-slate-800 bg-slate-950 px-4 py-3 text-xs text-slate-200">
                <div className="mb-2 text-sm font-semibold text-slate-100">Stock actuel</div>
                {stockRows.length > 0 ? (
                  <ul className="space-y-2">
                    {stockRows.map((row) => {
                      const combo = combinations.find((item) => item.id === row.idProductAttribute)
                      return (
                        <li key={row.id} className="flex items-center justify-between rounded-xl bg-slate-900 px-3 py-2 ring-1 ring-slate-800">
                          <span className="text-slate-300">
                            {row.idProductAttribute === 0
                              ? 'Principal'
                              : buildVariantLabel(combo, row.idProductAttribute)}
                          </span>
                          <span className="rounded-full bg-emerald-400 px-3 py-1 text-xs font-semibold text-slate-900">
                            {row.quantity}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <div className="text-slate-400">Aucun stock trouvé.</div>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-800 bg-slate-950 px-4 py-10 text-center text-sm text-slate-400">
              Sélectionne un produit pour gérer son stock.
            </div>
          )}
        </div>
      </div>

      {done ? (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm font-medium text-emerald-200 shadow-sm">
          Stock mis a jour.
        </div>
      ) : null}

      {logs.length > 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-950 px-4 py-3 text-xs text-slate-200 shadow-sm">
          <div className="mb-2 text-sm font-semibold text-slate-100">Logs</div>
          <pre className="whitespace-pre-wrap leading-6">{logs.join('\n')}</pre>
        </div>
      ) : null}
    </div>
  )
}
