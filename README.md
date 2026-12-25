# Deníček miminka

```sh
docker compose up --build -d
```

Otevřete http://localhost:8090. Na telefonu ve stejné síti otevřete adresu počítače s portem 8090.

Na přehledu zapíšete krmení nebo přebalení aktuálním časem i ručně. Každý úkon má vlastní časovou osu za posledních 24 hodin. V grafech lze vybrat první a poslední den období. V záznamech lze upravit typ úkonu a jeho čas nebo záznam smazat.

SQLite ukládá data do pojmenovaného Docker svazku `diary-data`. Příkaz `docker compose down` svazek zachová. Nové typy úkonů se přidávají do seznamu v `src/activities.ts`.

Aplikace má jeden společný deník bez uživatelských účtů. Každý s přístupem na port 8080 může záznamy zobrazit, upravit i smazat.
