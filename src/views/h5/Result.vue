<template>
  <div class="result-page">
    <div class="nav-fixed">
      <van-nav-bar title="测试结果" left-arrow @click-left="$router.back()" />
    </div>
    <div class="content-area">
      <van-loading v-if="loading" class="loading-wrap" />
      <template v-else-if="result">
        <div class="result-header">
          <div v-if="avatarUrl" class="avatar-wrap">
            <img :src="avatarUrl" :alt="result.type_name" class="type-avatar" />
          </div>
          <div class="type-badge">{{ result.type_code }}</div>
          <h2>{{ result.type_name }}</h2>
          <p class="type-desc">{{ result.summary }}</p>
        </div>
        <div class="section">
          <h3>四维倾向</h3>
          <RadarChart v-if="result.dimensions" :data="dimData" />
          <div class="dim-detail" v-if="result.dimensions">
            <div class="dim-item" v-for="(d, k) in result.dimensions" :key="k">
              <span class="dim-label">{{ d.label }}</span>
              <div class="dim-bar"><div class="dim-fill" :style="{ width: d.percent + '%' }"></div></div>
              <span class="dim-val">{{ d.percent }}%</span>
            </div>
          </div>
        </div>
        <div class="section" v-if="pType">
          <h3>人格详细描述</h3>
          <van-tabs v-model:active="activeTab">
            <van-tab title="概述"><div class="tab-content">{{ pType.overview }}</div></van-tab>
            <van-tab title="特征"><div class="tab-content"><ul><li v-for="(t,i) in parseJson(pType.traits)" :key="i">{{ t }}</li></ul></div></van-tab>
            <van-tab title="优势"><div class="tab-content"><ul><li v-for="(s,i) in parseJson(pType.strengths)" :key="i">{{ s }}</li></ul></div></van-tab>
            <van-tab title="劣势"><div class="tab-content"><ul><li v-for="(w,i) in parseJson(pType.weaknesses)" :key="i">{{ w }}</li></ul></div></van-tab>
            <van-tab title="职业"><div class="tab-content"><ul><li v-for="(c,i) in parseJson(pType.careers)" :key="i">{{ c }}</li></ul></div></van-tab>
            <van-tab title="人际"><div class="tab-content">{{ pType.relationships }}</div></van-tab>
          </van-tabs>
        </div>
        <div class="section" v-if="pType && parseJson(pType.celebrities).length > 0">
          <h3>名人参考</h3>
          <van-tag round color="#7232dd" v-for="name in parseJson(pType.celebrities)" :key="name" style="margin:4px">{{ name }}</van-tag>
        </div>
        <div class="actions">
          <van-button v-if="canShare" type="primary" block round :loading="shareLoading" @click="handleShare">保存分享海报</van-button>
          <van-button v-if="$route.query.token" type="primary" block round @click="$router.push('/')">我也测一测 / Take the test</van-button>
          <van-button v-else plain block round :style="canShare ? 'margin-top:10px' : ''" @click="$router.push('/')">返回首页</van-button>
        </div>
        <div class="disclaimer">MBTI 测试结果仅供参考，性格是复杂的，每个人都是独一无二的。</div>
        <SharePoster v-if="result" ref="posterRef" :type-code="result.type_code" :type-name="result.type_name" :description="result.summary" :dimensions="posterDimensions" :share-url="posterShareUrl" :avatar-url="avatarUrl" />
      </template>
      <van-empty v-else-if="!loading" description="暂无结果" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { showToast } from 'vant'
import * as testsApi from '@/api/tests'
import * as shareApi from '@/api/share'
import RadarChart from '@/components/RadarChart.vue'
import SharePoster from '@/components/SharePoster.vue'
import { getMbtiAvatarUrl } from '@/utils/mbtiAvatar'
import { getSiteOrigin } from '@/utils/site'
import { useAuthStore } from '@/stores/auth'
import type { ApiResponse, PersonalityType } from '@/types'

interface DimensionScore { score: number; percent: number; label: string }
interface ResultData { session: { id: number; user_id: number; status: string; result_type?: string }; type_code: string; type_name: string; dimensions: Record<string, DimensionScore>; summary: string; personality_type?: PersonalityType }
interface PosterRef { getPosterBlob: () => Promise<Blob | null> }

const route = useRoute()
const auth = useAuthStore()
const loading = ref(true)
const shareLoading = ref(false)
const result = ref<ResultData | null>(null)
const pType = ref<PersonalityType | null>(null)
const activeTab = ref(0)
const posterRef = ref<PosterRef | null>(null)
const posterShareUrl = ref('')

const avatarUrl = computed(() => getMbtiAvatarUrl(result.value?.type_code))
const canShare = computed(() => auth.isLoggedIn)

const dimData = computed(() => {
  if (!result.value?.dimensions) return {} as Record<string, number>
  const dims = result.value.dimensions; const data: Record<string, number> = {}
  for (const [key, val] of Object.entries(dims)) data[val.label || key] = val.percent
  return data
})

const posterDimensions = computed(() => {
  if (!result.value?.dimensions) return {} as Record<string, number>
  const dims = result.value.dimensions; const data: Record<string, number> = {}
  for (const [key, val] of Object.entries(dims)) data[val.label || key] = val.percent
  return data
})

function parseJson(v: string | undefined): string[] { if (!v) return []; try { return JSON.parse(v) as string[] } catch { return [] } }

async function handleShare() {
  if (!result.value) { showToast('无法分享'); return }
  shareLoading.value = true
  try {
    const sessionId = result.value.session.id
    const tokenRes = await shareApi.generateShareToken(sessionId) as ApiResponse<{ token: string }>
    posterShareUrl.value = `${getSiteOrigin()}/result/${sessionId}?token=${tokenRes.data.token}`
    await nextTick()
    const blob = await posterRef.value?.getPosterBlob()
    if (!blob) { showToast('生成海报失败，请重试'); return }
    const url = URL.createObjectURL(blob); const a = document.createElement('a')
    a.href = url; a.download = `MBTI-${result.value?.type_code || 'result'}.png`
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
    showToast('海报已生成，请保存到相册')
  } catch (e: unknown) { const err = e as { response?: { data?: { detail?: string } } }; showToast(err?.response?.data?.detail || '生成分享海报失败') }
  finally { shareLoading.value = false }
}

onMounted(async () => {
  const id = Number(route.params.id); const token = route.query.token as string
  if (!id) { loading.value = false; return }
  try {
    const res = await testsApi.getResult(id, token) as ApiResponse<ResultData>
    result.value = res.data; pType.value = res.data.personality_type || null
  } catch (e: unknown) {
    const err = e as { response?: { status?: number; data?: { detail?: string } } }
    if (err?.response?.status === 401) {
      showToast(token ? '分享链接无效或已过期' : '无权查看，请先登录')
    } else {
      showToast(err?.response?.data?.detail || '获取结果失败')
    }
  } finally { loading.value = false }
})
</script>

<style scoped>
.result-page { min-height: 100vh; display: flex; flex-direction: column; background: #f7f8fa; }
.nav-fixed { position: fixed; top: 0; left: 0; right: 0; z-index: 100; padding-top: env(safe-area-inset-top, 0px); background: #fff; }
.content-area { flex: 1; padding: 20px; padding-top: calc(66px + env(safe-area-inset-top, 0px)); padding-left: calc(20px + env(safe-area-inset-left, 0px)); padding-right: calc(20px + env(safe-area-inset-right, 0px)); }
.loading-wrap { text-align: center; padding: 60px 0; }
.result-header { text-align: center; padding: 20px 0 30px; }
.avatar-wrap { display: flex; justify-content: center; margin-bottom: 16px; }
.type-avatar { width: 200px; height: 200px; object-fit: contain; filter: drop-shadow(0 8px 20px rgba(102, 126, 234, 0.2)); }
.type-badge { display: inline-block; background: linear-gradient(135deg, #667eea, #764ba2); color: #fff; font-size: 36px; font-weight: bold; padding: 10px 24px; border-radius: 12px; margin-bottom: 10px; }
.result-header h2 { font-size: 22px; margin-bottom: 8px; }
.type-desc { font-size: 14px; color: #666; }
.section { background: #fff; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
.section h3 { font-size: 16px; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #f0f0f0; }
.tab-content { padding: 12px 0; line-height: 1.8; font-size: 14px; color: #333; }
.tab-content ul { padding-left: 20px; }
.tab-content li { margin-bottom: 4px; }
.dim-item { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.dim-label { width: 80px; font-size: 12px; color: #666; text-align: right; }
.dim-bar { flex: 1; height: 10px; background: #f0f0f0; border-radius: 5px; overflow: hidden; }
.dim-fill { height: 100%; background: linear-gradient(90deg, #667eea, #764ba2); border-radius: 5px; transition: width 0.5s; }
.dim-val { width: 40px; font-size: 14px; font-weight: bold; color: #667eea; }
.actions { margin-top: 20px; }
.disclaimer { text-align: center; font-size: 12px; color: #999; margin-top: 20px; padding-bottom: 20px; }
</style>