<script setup>
import { inject, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useLocale } from '../../composables/useLocale'
import { motion } from 'motion-v'
import { getBestsellers } from '../../api'
import Icon from '../common/Icon.vue'
import { categoryLabels, formatCurrency, productCoverUrl } from '../../utils/labels'

const router = useRouter()
const { locale } = useLocale()
const tr = (vi,en) => locale.value === "en" ? en : vi
const openProductDetail = inject('openProductDetail', null)
const addToCart = inject('addToCart', null)

const products = ref([])
const loading = ref(true)
const loadError = ref('')

onMounted(async () => {
  loading.value = true
  loadError.value = ''
  try {
    products.value = await getBestsellers(10)
  } catch {
    loadError.value = 'Không tải được danh sách. Thử lại sau.'
    products.value = []
  } finally {
    loading.value = false
  }
})

function onOpen(p) {
  if (openProductDetail) openProductDetail(p)
  else router.push({ name: 'product-detail', params: { id: String(p.id) } })
}

function onAdd(p) {
  if (addToCart) addToCart(p.id)
}
</script>

<template>
  <div class="top-products">
    <header class="ranking-header">
      <div>
        <p class="eyebrow">{{ tr('BẢNG XẾP HẠNG', 'THE LEADERBOARD') }} / JBAM</p>
        <h1 class="ranking-title">TOP <span>10</span></h1>
        <p class="lede">{{ tr('Những món được yêu thích nhất tại JBadminton.', 'The most popular products at JBadminton.') }}</p>
      </div>
      <span class="ranking-badge"><Icon name="bag" :size="18" /> {{ tr('Bán chạy', 'Bestsellers') }}</span>
    </header>

    <div v-if="loading" class="ranking-grid mt-8">
      <div v-for="i in 3" :key="i" class="surface h-64 shimmer" />
    </div>
    <p v-else-if="loadError" class="lede mt-10">{{ tr('Không tải được danh sách. Thử lại sau.', 'Could not load the ranking. Try again later.') }}</p>
    <p v-else-if="!products.length" class="lede mt-10">{{ tr('Chưa có sản phẩm bán chạy.', 'No bestseller products yet.') }}</p>
    <ol v-else class="ranking-grid">
      <motion.li v-for="(p,i) in products" :key="p.id"
        class="rank-card" :class="{ 'rank-leader':i===0, 'rank-podium':i===1||i===2, 'rank-standard':i>=3 }"
        :initial="{ opacity:0, y:18 }" :animate="{ opacity:1, y:0 }" :transition="{delay:Math.min(i,9)*0.055}">
        <button type="button" class="rank-media" :aria-label="tr('Xem ', 'View ')+p.name" @click="onOpen(p)">
          <span class="rank-number" aria-hidden="true">{{ String(i+1).padStart(2,'0') }}</span>
          <span v-if="i===0" class="leader-chip">{{ tr('HẠNG 1', 'NUMBER ONE') }}</span>
          <img :src="productCoverUrl(p)" :alt="p.name" :loading="i<3?'eager':'lazy'"/>
        </button>
        <div class="rank-info">
          <p class="rank-meta">{{ p.brand }} <span v-if="p.category">· {{ categoryLabels[p.category] || p.category }}</span></p>
          <button type="button" class="rank-name" @click="onOpen(p)">{{ p.name }}</button>
          <p class="rank-sales">{{ Number(p.sold_count || 0).toLocaleString(locale==='en'?'en-US':'vi-VN') }} {{ tr('đã bán', 'sold') }} <span v-if="Number(p.rating)>0">· ★ {{p.rating}}</span></p>
          <div class="rank-actions">
            <strong>{{ Number(p.price)>0 ? formatCurrency(p.price) : tr('Xem giá','View price') }}</strong>
            <button v-if="Number(p.price)>0 && addToCart" type="button" class="icon-btn rank-cart" :aria-label="tr('Thêm vào giỏ: ','Add to cart: ')+p.name" @click="onAdd(p)"><Icon name="bag" :size="19" /></button>
            <button v-else type="button" class="rank-detail" @click="onOpen(p)">{{ tr('Chi tiết', 'Details') }} →</button>
          </div>
        </div>
      </motion.li>
    </ol>
    <div class="mt-10 text-center">
      <button type="button" class="btn-primary px-7 py-3.5 rounded-2xl text-[15px]" @click="router.push({name:'shop'})">{{ tr('Xem toàn bộ cửa hàng', 'Explore the shop') }} →</button>
    </div>
  </div>
</template>

<style scoped>
.top-products{max-width:1400px;margin:0 auto;padding:12px 0 30px}
.ranking-header{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;margin-bottom:32px}
.ranking-title{font-family:inherit;font-size:clamp(72px,11vw,164px);font-weight:900;line-height:.86;letter-spacing:-.085em;margin:16px 0 22px;color:var(--text)}
.ranking-title span{color:var(--text);-webkit-text-stroke:1px var(--text);-webkit-text-fill-color:transparent}
.ranking-header .lede{max-width:600px}
.ranking-badge{display:inline-flex;align-items:center;gap:8px;padding:10px 15px;border-radius:999px;border:1px solid var(--line);font-size:13px;font-weight:600;white-space:nowrap}
.ranking-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;list-style:none;padding:0;margin-top:0;align-items:stretch}
.rank-card{min-width:0;overflow:hidden;border-radius:var(--r-lg);border:1px solid var(--line);background:var(--bg-1);display:flex;flex-direction:column;transition:box-shadow .25s,border-color .25s}
.rank-card:hover{border-color:var(--line-2);box-shadow:var(--shadow-md)}
.rank-media{position:relative;display:block;overflow:hidden;isolation:isolate;width:100%;aspect-ratio:1.25;background:#f2f2f2;cursor:pointer;padding:14px}
.rank-media img{position:relative;z-index:1;width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply;transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.rank-media:hover img{transform:scale(1.05)}
.rank-number{position:absolute;z-index:2;display:inline-flex;align-items:center;justify-content:center;min-width:38px;height:29px;padding:0 10px;background:#111;color:#fff;border-radius:999px;font-size:13px;font-weight:700;letter-spacing:.025em;line-height:1;top:14px;left:14px;pointer-events:none}
.leader-chip{position:absolute;z-index:2;right:18px;top:20px;font-size:11px;letter-spacing:.13em;background:#111;color:white;padding:8px 14px;font-weight:800;border-radius:999px}
.rank-info{display:flex;flex-direction:column;flex:1;padding:17px;min-width:0}
.rank-meta{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--text-2);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rank-name{font-size:15px;font-weight:700;text-align:left;line-height:1.3;margin:6px 0;cursor:pointer;overflow-wrap:anywhere}
.rank-name:hover{text-decoration:underline;text-underline-offset:3px}
.rank-sales{font-size:12px;color:var(--text-2);margin-bottom:14px}
.rank-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto}
.rank-actions strong{font-size:16px;font-weight:700;color:var(--text)}
.rank-cart{width:38px;height:38px;flex:none}
.rank-detail{font-size:12px;font-weight:600;text-align:right;cursor:pointer}
.rank-leader{grid-column:span 2;grid-row:span 2}
.rank-leader .rank-media{flex:1;min-height:340px;aspect-ratio:auto;height:0;padding:42px}
.rank-leader .rank-number{font-size:15px;min-width:46px;height:34px;left:18px;top:18px}
.rank-leader .rank-info{flex:none;padding:24px}
.rank-leader .rank-name{font-size:clamp(22px,2.4vw,34px)}
.rank-leader .rank-actions strong{font-size:25px}
.rank-podium{grid-column:span 2;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}
.rank-podium .rank-media{aspect-ratio:auto;height:100%;min-height:210px;padding:25px}
.rank-podium .rank-number{font-size:13px}
.rank-podium .rank-info{justify-content:center;padding:20px}
.rank-podium .rank-name{font-size:clamp(16px,2vw,24px)}
.rank-standard{margin-top:3px}
@media(max-width:900px){.ranking-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.rank-leader{grid-column:span 2;grid-row:auto}.rank-leader .rank-media{height:360px;min-height:0}.rank-podium{grid-column:span 1;display:flex}.rank-podium .rank-media{height:auto;min-height:0;aspect-ratio:1.1}.rank-podium .rank-info{padding:15px}.ranking-title{font-size:clamp(65px,15vw,132px)}}
@media(max-width:520px){.ranking-header{align-items:flex-start;flex-direction:column;gap:8px;margin-bottom:24px}.ranking-badge{padding:7px 12px}.rank-leader .rank-media{height:270px;padding:30px}.rank-leader .rank-info{padding:18px}.rank-card{border-radius:14px}.rank-number{top:9px;left:9px;font-size:12px;min-width:32px;height:26px;padding:0 8px}.rank-podium .rank-number{font-size:12px}.rank-info,.rank-podium .rank-info{padding:11px}.rank-name{font-size:13px}.rank-actions strong{font-size:13px}.rank-cart{width:32px;height:32px}.rank-meta{font-size:9px}.rank-actions{align-items:center}.rank-detail{font-size:11px}.rank-sales{font-size:11px}.rank-media{padding:10px}}
@media(prefers-reduced-motion:reduce){.rank-card,.rank-media img{transition:none}}
</style>
