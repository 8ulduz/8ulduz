# Azərbaycan dili lüğətləri: mənbə və lisenziya

Bu qovluq dil qapısının (`.github/scripts/dil-yoxla.cjs`) lüğətləridir. Qapının necə işlədiyi: [docs/sosial-video.md](../../../docs/sosial-video.md) «Dil qapısı».

| Fayl | Nədir | Mənbə | Lisenziya |
|---|---|---|---|
| `az.dic` | Azərbaycan orfoqrafiya lüğəti: 42 937 kök, söz növü işarəsi ilə (`N`, `O` isim; `A`, `J` sifət; `V`, `E` fel; `D`, `B` zərf …) | [mozillaz/spellchecker](https://github.com/mozillaz/spellchecker) (`dictionaries/az.dic`, 2018-08-07-dəki nüsxə), Mozilla Azərbaycan; söz siyahısı azerdict.com-dandır | **MPL-2.0** — mətni `MPL-2.0.txt`. Fayl dəyişdirilməyib. |
| `korpus.txt` | Azərbaycan saytlarının xəbərlərində ən azı 3 dəfə, 3 fərqli saytda işlənən, `az.dic`-dən düzəlməyən sözlər (adlar, yeni alınma sözlər), sayı ilə | öz xəbər arxivimiz (`arxiv` budağı) — yalnız ayrı-ayrı sözlər və tezlik, mətn yoxdur; `dil-lugat.cjs qur` | layihənin öz məlumatı |
| `tezlik.txt` | `az.dic`-dən düzələn söz formalarının həmin arxivdəki sayı (ən azı 30 dəfə, 3 fərqli saytda) — sayı ilə; yalnız «yazı səhvi ola bilər» təklifi üçün | öz xəbər arxivimiz (`arxiv` budağı) — yalnız ayrı-ayrı sözlər və tezlik, mətn yoxdur; `dil-lugat.cjs qur` | layihənin öz məlumatı |
| `tr.txt` | türk saytlarının xəbərlərində işlənən, Azərbaycan lüğətində olmayan sözlər | eyni arxivin türkcə sətirləri; `dil-lugat.cjs qur` | layihənin öz məlumatı |
| `turk.txt` | türk sözü → Azərbaycan qarşılığı (əl ilə) | redaksiya | layihənin öz məlumatı |
| `kalka.txt` | hərfi tərcümə ifadəsi → düzgün ifadə (əl ilə) | redaksiya | layihənin öz məlumatı |
| `elave.txt` | lüğətdə olmayan düzgün Azərbaycan sözləri (əl ilə) | redaksiya | layihənin öz məlumatı |
| `cixar.txt` | lüğətdən çıxarılan köhnə və ya səhv yazılış (əl ilə; `az.dic` faylının özü dəyişmir) | redaksiya | layihənin öz məlumatı |
| `say.txt` | say qapısının sözləri: müddət vahidləri, sayğaclar, say sözləri (əl ilə; xəbər arxivində ölçülüb) | redaksiya | layihənin öz məlumatı |
| `idman.txt` | idman növləri: növü tanıdan sözlər, o növdə olmayan terminlər və qarşılıqları (əl ilə) | redaksiya | layihənin öz məlumatı |
| `gosteris.txt` | Gemini-yə gedən dil göstərişi | redaksiya | layihənin öz məlumatı |

`az.dic` MPL-2.0 ilə yayılır: faylın özü və ona edilən dəyişiklik eyni lisenziya ilə açıq qalmalıdır (bu repo açıqdır, fayl dəyişdirilməyib); onu işlədən kod və qalan fayllar bu şərtə düşmür. Lisenziya kommersiya istifadəsinə və yayıma icazə verir, ödəniş tələb etmir. `az.aff` (şəkilçi qaydaları) götürülməyib: orada yalnız isim şəkilçilərinin bir hissəsi var, qapı öz qaydalarını işlədir (`dil-yoxla.cjs` «Şəkilçilər»).

Yeni söz = bir sətir: düzgün Azərbaycan sözü `elave.txt`-yə, türk sözü `turk.txt`-yə, qısaltmanın oxunuşu `.github/ses-server/ses-lugat.json`-a. Kod dəyişmir.
