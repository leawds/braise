@meta
cible: 15
examen:
Ce module d'exemple montre tout ce que Braise sait afficher. L'examen fictif dure **45 minutes** et vaut 20 points : deux exercices de calcul, sans calculatrice.
fiabilite: Exemple. Ce cours a été écrit pour la démonstration, il ne correspond à aucun vrai module.
strategie:
1. Commence par **lire** un nombre binaire : tout le reste en dépend.
2. Apprends les puissances de 2 jusqu'à 256.
3. Termine par l'addition, car elle réutilise les deux premières étapes.
@axes
LIR | Lire le binaire | 1.0
ECR | Écrire en binaire | 1.0
HEX | Hexadécimal | 1.0
ADD | Addition | 1.0
LIM | Limites et débordement | 1.0
VER | Vérifier son calcul | 1.0
@bareme
Lire un nombre | 6 | e1 | convertir du binaire vers le décimal
Écrire un nombre | 7 | e2 | divisions successives, hexadécimal
Additionner | 7 | e3 | retenues et débordement
@regles
- Note toujours la base : `101` ne veut rien dire tout seul.
- Vérifie chaque conversion en la refaisant dans l'autre sens.
- Sur 8 bits, écris exactement 8 chiffres.
@formules
### Puissances de 2
| Rang | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| Poids | 128 | 64 | 32 | 16 | 8 | 4 | 2 | 1 |
### Limites
- Plus grand nombre sur n bits : `2^n − 1`
- Un chiffre hexadécimal vaut 4 bits
@pieges
- Lire les restes de haut en bas : il faut partir du dernier.
- Oublier que le rang commence à 0.
- Garder 9 chiffres dans un résultat sur 8 bits.
@etape e1 | Lire un nombre binaire | 6 | essentiel | Donner la valeur décimale d'un nombre écrit en binaire.
@lecon l1 | Le poids de chaque chiffre | 12 | Convertir un nombre binaire en décimal.
Tu lis 45 sans y penser : 4 dizaines et 5 unités. Chaque chiffre a un poids, et ce poids dépend de sa place. Le binaire fonctionne exactement de la même façon, avec deux chiffres seulement.

> **Définition.** Un **bit** est un chiffre binaire : il vaut 0 ou 1. Un groupe de 8 bits s'appelle un **octet**.

### Le poids double à chaque rang
En décimal, le poids est multiplié par 10 quand on avance d'une place vers la gauche. En binaire, il est multiplié par **2**. Le chiffre le plus à droite a le rang 0 et le poids 1.

| Rang | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|
| Poids | 32 | 16 | 8 | 4 | 2 | 1 |
| Chiffre | 1 | 0 | 1 | 1 | 0 | 1 |

### La méthode
On garde les poids placés sous un 1, puis on les additionne. Pour `101101`, on garde 32, 8, 4 et 1. Leur somme donne **45**.

> **Méthode.** Écris les poids au-dessus des chiffres en partant de la droite. Barre ceux qui sont sous un 0. Additionne les autres.

### Vérifier vite
Un nombre binaire qui se termine par 1 est toujours **impair**, car seul le poids 1 est impair. Si tu trouves un résultat pair pour `101101`, tu sais déjà qu'il est faux. Ce petit contrôle prend une seconde et évite une erreur fréquente.

> **À retenir.** Rang 0 à droite, poids 1, puis on double vers la gauche.
=== QUESTIONS
? Quel est le poids du rang 4 ?
- [ ] 4
- [ ] 8
- [x] 16
Les poids sont 1, 2, 4, 8, 16 : le rang 4 est le cinquième.
? Combien vaut `110` en décimal ?
6, car 4 + 2 = 6.
? `1001` est-il pair ou impair ?
Impair : il se termine par 1.
@sujet t1 | Lire des nombres | cours | Exercice d'exemple | 10 |  | braise
@exo 1 | Du binaire au décimal | 4 | 8 | l1 | ax1,ax6
**1.** Convertis `1011010` en décimal.

**2.** Sans calculer, dis si `1110111` est pair ou impair.
--- aide
Écris d'abord les poids 64, 32, 16, 8, 4, 2, 1 au-dessus des chiffres.
--- etapes
1. Repère les chiffres 1 et garde leur poids.
2. Regarde seulement le dernier chiffre.
--- solution
**1.** On garde 64, 16, 8 et 2. La somme donne **90**.

**2.** Le dernier chiffre est 1 : le nombre est **impair**.
--- pieges
- Commencer à compter les rangs par la gauche.
@etape e2 | Écrire un nombre | 7 | essentiel | Passer du décimal au binaire, puis à l'hexadécimal.
@lecon l2 | Divisions successives et hexadécimal | 15 | Écrire un nombre décimal en binaire et en hexadécimal.
On sait lire. Il faut maintenant faire le chemin inverse : partir de 45 et retrouver `101101`. Une seule opération suffit, la division par 2.

### Diviser jusqu'à zéro
On divise le nombre par 2, on note le **reste**, puis on recommence avec le quotient. On s'arrête quand le quotient vaut 0.

| Division | Quotient | Reste |
|---|---|---|
| 45 ÷ 2 | 22 | 1 |
| 22 ÷ 2 | 11 | 0 |
| 11 ÷ 2 | 5 | 1 |
| 5 ÷ 2 | 2 | 1 |
| 2 ÷ 2 | 1 | 0 |
| 1 ÷ 2 | 0 | 1 |

> **Méthode.** Lis les restes **de bas en haut**. Ici, on obtient `101101`.

Le premier reste trouvé est le chiffre de droite, celui du poids 1. C'est pour cela que la lecture se fait à l'envers.

### L'hexadécimal, un binaire plus court
> **Définition.** L'**hexadécimal** est la base 16. Ses chiffres vont de 0 à 9, puis de A (10) à F (15).

Un chiffre hexadécimal représente exactement **4 bits**. On découpe donc le nombre binaire en groupes de 4 en partant de la droite, et on complète le dernier groupe avec des zéros.

| Groupe | `0010` | `1101` |
|---|---|---|
| Valeur | 2 | 13 |
| Hexadécimal | 2 | D |

Donc 45 s'écrit `2D`. On vérifie avec les poids de la base 16, qui valent 16 et 1 : deux fois 16, plus 13, donne bien 45.

> **À retenir.** Les restes se lisent de bas en haut, et 4 bits font un chiffre hexadécimal.
=== QUESTIONS
? Dans quel ordre lit-on les restes ?
- [ ] de haut en bas
- [x] de bas en haut
- [ ] dans n'importe quel ordre
Le premier reste est le chiffre de poids 1, donc celui de droite.
? Que vaut le chiffre hexadécimal `F` ?
15.
? Combien de bits faut-il pour deux chiffres hexadécimaux ?
8 bits, soit un octet.
@sujet t2 | Écrire des nombres | cours | Exercice d'exemple | 10 |  | braise
@exo 1 | Trois écritures du même nombre | 5 | 10 | l2 | ax2,ax3
Écris 77 en binaire, puis en hexadécimal.
--- aide
Commence par les divisions par 2, puis découpe le résultat en groupes de 4.
--- etapes
1. Note les restes des divisions successives.
2. Lis-les de bas en haut.
3. Complète le groupe de gauche avec un zéro.
--- solution
Les restes, lus de bas en haut, donnent `1001101`. En groupes de 4 : `0100` et `1101`, donc **4D**.

Vérification : quatre fois 16, plus 13, donne 77.
--- pieges
- Découper les groupes en partant de la gauche.
@etape e3 | Additionner | 7 | important | Poser une addition sur 8 bits et reconnaître un débordement.
@lecon l3 | Retenues et débordement | 14 | Additionner deux octets et dire si le résultat est juste.
Une addition binaire se pose comme une addition décimale. La seule différence : la retenue apparaît dès qu'on atteint 2, et non 10.

### Quatre cas à connaître
| Calcul | Chiffre écrit | Retenue |
|---|---|---|
| 0 + 0 | 0 | 0 |
| 0 + 1 | 1 | 0 |
| 1 + 1 | 0 | 1 |
| 1 + 1 + 1 | 1 | 1 |

### Un exemple complet
On additionne 110 et 53 sur 8 bits :

```
  01101110
+ 00110101
----------
  10100011
```

Le résultat se lit 128 + 32 + 2 + 1, soit **163**. C'est bien la somme de 110 et de 53.

### Quand le résultat ne tient plus
> **Définition.** Il y a **débordement** quand le résultat demande plus de bits que la place disponible.

Sur 8 bits, on ne peut pas dépasser 255. Si on additionne 200 et 100, la dernière retenue sort de l'octet. La machine garde seulement les 8 bits de droite, `00101100`, et affiche 44 au lieu de 300. L'écart vaut toujours 256, le poids de la retenue perdue.

> **Méthode.** Pour des nombres positifs, regarde la dernière retenue. Si elle vaut 1, il y a débordement et le résultat affiché est faux.

> **À retenir.** Sur n bits, le plus grand nombre positif est `2^n − 1`.
=== QUESTIONS
? Combien vaut 1 + 1 + 1 en binaire ?
- [ ] `10`
- [x] `11`
- [ ] `111`
On écrit 1 et on retient 1.
? Quel est le plus grand nombre positif sur 8 bits ?
255.
? Comment repérer un débordement entre deux nombres positifs ?
La dernière retenue vaut 1.
@sujet t3 | Additionner deux octets | cours | Exercice d'exemple | 10 |  | braise
@exo 1 | Une addition qui déborde | 5 | 10 | l3 | ax4,ax5
Additionne `11001000` et `01100100` sur 8 bits. Le résultat affiché est-il juste ?
--- aide
Calcule aussi la somme en décimal pour comparer.
--- etapes
1. Pose l'addition avec les retenues.
2. Regarde la dernière retenue.
--- solution
On obtient `00101100` avec une dernière retenue de 1. En décimal, 200 + 100 = 300, alors que `00101100` vaut 44 : il y a **débordement**, le résultat affiché est faux.
--- pieges
- Écrire un neuvième chiffre au lieu de signaler le débordement.
@sujet b1 | Examen blanc de démonstration | cours | Exercice d'exemple | 45 |  | braise | blanc
@exo 1 | Conversions | 8 | 20 | l2 | ax1,ax2,ax3
**1.** Convertis `110110` en décimal.

**2.** Convertis `A7`, écrit en hexadécimal, en décimal.

**3.** Écris 19 en binaire.
--- aide
Écris les poids de chaque base avant de calculer.
--- solution
**1.** 32 + 16 + 4 + 2 = **54**.

**2.** Dix fois 16, plus 7, donne **167**.

**3.** `10011`, car 16 + 2 + 1 = 19.
@exo 2 | Addition sur 8 bits | 12 | 25 | l3 | ax4,ax5,ax6
Additionne `01011001` et `00101110` sur 8 bits. Vérifie en décimal et dis s'il y a débordement.
--- aide
Convertis les deux nombres en décimal avant de poser l'addition.
--- solution
Le résultat est `10000111`. En décimal, 89 + 46 = 135, et `10000111` vaut bien 135. La dernière retenue vaut 0 : **pas de débordement**.
@cartes
ax1 | Poids du rang 5 | 32
ax2 | Dans quel ordre lit-on les restes ? | De bas en haut
ax3 | Un chiffre hexadécimal, combien de bits ? | 4
ax4 | 1 + 1 en binaire | 0, et je retiens 1
ax5 | Plus grand nombre positif sur 8 bits | 255
ax6 | Un nombre qui se termine par 1 est… | impair
