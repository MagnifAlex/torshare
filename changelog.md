# История изменений

## v0.99.172
- Переход на бренд **TorShare** (`magnifalex/torshare`) и публикацию `t.js` + `help.html` через GitHub Pages (`https://magnifalex.github.io/torshare/t.js`) с полной обратной совместимостью существующих профилей и БД.
- Удалён зашитый в код зашифрованный сейф серверов (`ENCRYPTED_SERVER_VAULT`) и PBKDF2-криптография (~35 КБ кода): адрес сервера синхронизации теперь вводится напрямую.

## v0.99.171
- Удалены обвязки автозакрытия однофайлового окна состава торрента при выходе из плеера.
- Аудит кода и 6 исправлений: учёт `card_progress` в `snapshotDigest`/`timelineDigest`, сброс кэша `fileViewRev`, 72-часовая защита и лимит 400 записей в `mergeCardProgressMaps`, троттлинг записи `recordCardProgressBridge`, защита `sendSyncPut` от гонки при смене профиля и поле `hash` в `file_view`.
