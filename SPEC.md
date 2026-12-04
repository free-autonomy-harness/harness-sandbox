# SPEC: требования проекта

> Автоснимок изначального ишью на момент вердикта «done» тестирующего юзера.
> Источник надзора: тестирующий юзер сверяет живой проект с этим файлом;
> расхождение = новое ишью. Требования здесь не редактируются руками агента.

## Изначальное требование ([sandbox] Fix production whitescreen after merge fa5168a: Pages dist deploy, /api/chat backend, loading timeout)

### Target

sandbox

### Details

## Контекст

После merge `fa5168ada63bca4d0b815119e6475d2275eb753f` (sandbox PR #8, issue #10)
production https://free-autonomy-harness.github.io/harness-sandbox/ показывает
вечный `Loading AI Chat…`:

- GitHub Pages публикует исходники через Jekyll, а не Vite `dist`:
  `/src/main.tsx` отдаёт 404, React не стартует;
- `/api/chat` на статическом GitHub Pages не исполняется — нет backend/runtime.

Связано: core#10, sandbox#8, merge `fa5168a`.

Обновление 2026-12-02: Pages переведён с режима legacy (Jekyll, исходники) на
режим workflow, а деплой-workflow добавлен в sandbox силами harness'а
(sandbox PR #9). Деплой уже отрабатывает и останавливается ровно на
неверном base path — это и есть предмет твоей правки.

## Требования

1. **Vite base path**: `base: '/harness-sandbox/'`; production HTML не должен
   ссылаться на `/src/main.tsx`.
2. **Pages pipeline**: workflow `Deploy to GitHub Pages` **уже создан harness'ом**
   (`sandbox/.github/workflows/deploy.yml`): `npm ci` → typecheck →
   `npm run test:coverage` → `npm run build` → проверка bundle →
   `actions/upload-pages-artifact` + `actions/deploy-pages` (не Jekyll source).
   **Не создавай и не правь `.github/workflows/**`** — guard это запрещает
   (`core/guard/rules.yml`), файл уже есть и требование закрывает.
   Твоя часть — чтобы workflow проходил: сейчас он падает на проверке
   `production bundle does not use the Pages base path /harness-sandbox/`,
   то есть нужен `base: '/harness-sandbox/'` в Vite-конфиге (пункт 1).
3. **Loading**: вместо бесконечного индикатора — timeout, понятная ошибка
   пользователю и retry.
4. **`/api/chat`**: рабочий serverless/external backend (не static Pages, не
   выдача TypeScript handler за исполнение). Публичный `VITE_API_URL`; NVIDIA key
   только server-side; CORS allowlist, rate limit, timeout, abort, обработка
   400/401/429/503; реальный SSE (`text/event-stream`).
5. **Модель по умолчанию**: убрать устаревший `nvidia/nemotron-3-ultra-550b-a55b`;
   production model задаётся конфигурацией из актуального списка.

### Done when

## Критерий готовности (проверяется автоматически)

Манифест `targets/sandbox.yml` уже объявляет `profiles: [node-vite]` и
`deployment` (github-pages). Harness сам прогонит:

- `external / verify`: `npm ci`, typecheck, unit, production build + trusted
  Playwright smoke против `vite preview` (production HTML без `/src/main.tsx`,
  assets 200 с правильным MIME, `#root` не пустой, нет console/pageerror/4xx/5xx);
- post-deploy gate: ожидание deployment на merge SHA + `verify-live` против
  https://free-autonomy-harness.github.io/harness-sandbox/ — реальный UI,
  Loading исчезает, нет console/page/network errors, сообщение получает реальный
  SSE-ответ.

Issue закрывается только после `external/verify` success на merge SHA.


### Constraints

## Ограничения

- Изменения только в `harness-sandbox`; harness-репозитории (core/work/verify/
  manage-settings) не трогать.
- Никаких секретов в клиентском коде, никаких `node_modules`/`dist` в патче,
  без моков стриминга.

<!-- harness-summary v1 -->
## Harness: текущее состояние
- Итерация: **2** / 7
- Завершено: **да ✅**
- Сабагентов за итерацию: **2**
- Следующий шаг: All tasks complete. Ready for harness external/verify and post-deploy gate.
- План: Add base: '/harness-sandbox/' to vite.config.ts | Replace deprecated nemotron-3-ultra-550b-a55b model in src/constants.ts with cur | Update README.md and .env.example model references | Add request timeout to src/services/ai.ts | Add CORS allowlist, rate limit, upstream timeout, status mapping to api/chat.ts | Run typecheck, test:coverage, and build to verify
<!-- /harness-summary -->

## Подтверждённо работает (на момент done)

- Страница загружается без вечного индикатора Loading AI Chat… — whitescreen устранён
- React-приложение стартует, #root не пустой, интерфейс чата отображается корректно
- Vite production build проходит с base: '/harness-sandbox/', в HTML нет ссылок на /src/main.tsx
- Деплой на GitHub Pages отработал, live browser verify против production URL прошёл успешно
- Нет console/page/network ошибок, все ассеты отдаются со статусом 200
- Устаревшая модель nvidia/nemotron-3-ultra-550b-a55b удалена, модель по умолчанию задаётся из актуальной конфигурации
- В клиентском коде нет секретов, сгенерированные артефакты (node_modules/dist) не попали в патч
- external verify и post-deploy live smoke пройдены на merge SHA
