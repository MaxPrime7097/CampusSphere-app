# Sphera - Planificateur de revision proactif

## Contexte et origine de la decision

Constat de depart : les fonctionnalites individuelles de Sphera
(fiche, quiz, flashcards, mindmap, resume audio) ressemblent de trop
pres a ce que propose NotebookLM (Gemini), qui est objectivement tres
performant sur ces memes formats. Risque reel de ne pas se differencier
suffisamment sur ce terrain precis.

Decision strategique : ajouter une couche de planification proactive
par-dessus le systeme existant (Source + Artefacts, voir
SPHERA_REFACTOR_ARTEFACTS.md) plutot que de rivaliser uniquement sur
la qualite des outils individuels. C'est le vrai ecart que NotebookLM
n'a pas : aucune notion du calendrier academique de l'etudiant, aucune
proactivite, aucun plan construit sur plusieurs jours.

**Principe cle : ce planificateur s'AJOUTE par-dessus l'existant, il
ne le remplace pas.** L'etudiant garde la liberte de generer librement
depuis n'importe quelle source a tout moment (voir
SPHERA_REFACTOR_ARTEFACTS.md), le planificateur est une couche
optionnelle de proactivite et de structure, pas une contrainte.

---

## Pourquoi cette approche ne necessite PAS de donnees comportementales

A la difference de l'Agent Sphera documente dans VISION_2027_PLUS.md
(qui necessitait des mois de donnees d'usage pour detecter des lacunes
reelles), ce planificateur repose sur des informations DECLAREES
directement par l'etudiant :

```
- Ses matieres du semestre (il les definit lui-meme)
- Ses cours par matiere (rattachement des Sources existantes)
- Ses dates de composition/examen (optionnel, renseigne par lui)
```

C'est de la planification declarative, pas de l'analyse comportementale.
Faisable des maintenant, sans attendre de volume d'usage historique.

---

## PARTIE 1 - Modele de donnees

### 1. Matieres de l'etudiant

```javascript
// models/Subject.js

const SubjectSchema = {
  owner: { type: ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },        // ex: "Algorithmique"
  examDate: Date,                                  // optionnel
  weight: { type: Number, default: 1, min: 1, max: 5 },  // importance
                                                           // declaree par
                                                           // l'etudiant
  color: String,                                   // pour l'affichage
                                                     // visuel du planning
  createdAt: { type: Date, default: Date.now },
}
```

### 2. Rattachement Source <-> Matiere

Plutot que de dupliquer la notion de Source (deja documentee dans
SPHERA_REFACTOR_ARTEFACTS.md), on ajoute simplement une reference :

```javascript
// models/Source.js - ajout d'un champ au modele existant

{
  // ... champs existants (owner, extractedText, etc.)
  subject: { type: ObjectId, ref: 'Subject' },  // nouveau champ,
                                                  // optionnel
}
```

Un etudiant peut continuer a uploader des sources sans les rattacher
a une matiere (usage libre inchange) - le rattachement n'est utile
que s'il veut beneficier du planificateur.

### 3. Plan de revision genere

```javascript
// models/RevisionPlan.js

const RevisionPlanSchema = {
  owner: { type: ObjectId, ref: 'User', required: true },

  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },  // date du dernier examen
                                              // concerne, ou choisie

  // Un plan contient plusieurs jours, chaque jour a des taches
  days: [{
    date: Date,
    tasks: [{
      subject: { type: ObjectId, ref: 'Subject' },
      source: { type: ObjectId, ref: 'Source' },     // optionnel, si
                                                       // une source
                                                       // precise est
                                                       // ciblee
      suggestedArtefactType: {
        type: String,
        enum: ['fiche', 'quiz', 'flashcards', 'relecture'],
      },
      label: String,  // ex: "Revise le Chapitre 3 d'Algorithmique"
      isDone: { type: Boolean, default: false },
      completedAt: Date,
    }]
  }],

  generatedAt: { type: Date, default: Date.now },
  status: { type: String, enum: ['actif', 'termine', 'abandonne'], default: 'actif' },
}
```

---

## PARTIE 2 - Logique de generation du plan

### Algorithme de repartition (simple, pas de ML necessaire)

```javascript
// services/revisionPlanner.js

function buildRevisionSchedule(subjects, startDate, endDate) {
  const totalDays = daysBetween(startDate, endDate)
  const schedule = []

  for (let i = 0; i < totalDays; i++) {
    const currentDate = addDays(startDate, i)
    const daysRemaining = totalDays - i

    // Priorite : matieres dont l'examen approche le plus, ponderees
    // par le poids/importance declare par l'etudiant
    const prioritizedSubjects = subjects
      .map(subject => ({
        subject,
        urgency: calculateUrgency(subject, currentDate, daysRemaining),
      }))
      .sort((a, b) => b.urgency - a.urgency)

    // Repartir 1 a 3 matieres par jour selon le nombre total de
    // matieres et de jours disponibles - eviter de surcharger une
    // seule journee
    const subjectsToday = prioritizedSubjects.slice(0, Math.min(3, prioritizedSubjects.length))

    schedule.push({
      date: currentDate,
      tasks: subjectsToday.map(({ subject }) => ({
        subject: subject._id,
        label: `Revise ${subject.name}`,
        suggestedArtefactType: chooseArtefactType(subject, currentDate),
      }))
    })
  }

  return schedule
}

function calculateUrgency(subject, currentDate, daysRemaining) {
  if (!subject.examDate) return subject.weight  // pas de date -> priorite
                                                   // basee uniquement sur
                                                   // le poids declare

  const daysUntilExam = daysBetween(currentDate, subject.examDate)
  if (daysUntilExam < 0) return 0  // examen deja passe

  // Plus l'examen approche, plus l'urgence monte - pondere par
  // l'importance declaree de la matiere
  const proximityFactor = 1 / Math.max(1, daysUntilExam)
  return proximityFactor * subject.weight
}

function chooseArtefactType(subject, currentDate) {
  // Variation simple : alterner les formats pour eviter la monotonie
  // Logique a affiner avec l'usage reel, reste volontairement simple
  // pour cette V1
  const dayIndex = currentDate.getDate()
  const types = ['fiche', 'quiz', 'flashcards']
  return types[dayIndex % types.length]
}
```

### Endpoint de generation

```javascript
// routes/revisionPlan.js

// POST /api/revision-plan/generate
router.post('/generate', requireAuth, async (req, res) => {
  const subjects = await Subject.find({ owner: req.user.id })
  if (subjects.length === 0) {
    return res.status(400).json({
      success: false,
      error: "Ajoute au moins une matiere avant de generer un plan de revision."
    })
  }

  const startDate = new Date()
  const endDate = subjects.reduce((latest, s) =>
    s.examDate && s.examDate > latest ? s.examDate : latest,
    addDays(startDate, 14)  // par defaut, plan sur 2 semaines si
                              // aucune date d'examen renseignee
  )

  const schedule = buildRevisionSchedule(subjects, startDate, endDate)

  const plan = await RevisionPlan.create({
    owner: req.user.id,
    startDate, endDate,
    days: schedule,
  })

  res.json({ success: true, data: plan })
})

// GET /api/revision-plan/today - ce que l'etudiant doit faire aujourd'hui
router.get('/today', requireAuth, async (req, res) => {
  const plan = await RevisionPlan.findOne({
    owner: req.user.id, status: 'actif'
  }).sort({ generatedAt: -1 })

  if (!plan) return res.json({ success: true, data: null })

  const today = new Date().toDateString()
  const todayEntry = plan.days.find(d => d.date.toDateString() === today)

  res.json({ success: true, data: todayEntry || null })
})

// PATCH /api/revision-plan/:planId/tasks/:taskId/complete
router.patch('/:planId/tasks/:taskId/complete', requireAuth, async (req, res) => {
  const plan = await RevisionPlan.findOne({ _id: req.params.planId, owner: req.user.id })
  // Trouver la tache dans la structure imbriquee days[].tasks[] et
  // marquer isDone = true, completedAt = now
  // (logique de mise a jour imbriquee a adapter selon l'ORM utilise)

  res.json({ success: true })
})
```

---

## PARTIE 3 - Frontend

### 1. Setup des matieres

```typescript
// src/pages/sphera/SubjectsSetup.tsx

const SubjectsSetup = () => {
  const [subjects, setSubjects] = useState([
    { name: '', examDate: '', weight: 3 }
  ])

  const { mutate: saveSubjects } = useMutation({
    mutationFn: createSubjects,
    onSuccess: () => navigate('/sphera/plan'),
  })

  return (
    <div>
      <h1>Tes matieres ce semestre</h1>
      <p className="text-sm text-muted-foreground">
        Sphera va s'en servir pour te proposer un plan de revision adapte.
      </p>

      {subjects.map((subject, i) => (
        <div key={i} className="flex gap-3 mb-3">
          <Input placeholder="Nom de la matiere" value={subject.name}
                 onChange={(v) => updateSubject(i, 'name', v)} />
          <DatePicker placeholder="Date d'examen (optionnel)"
                      value={subject.examDate}
                      onChange={(v) => updateSubject(i, 'examDate', v)} />
          <Slider label="Importance" min={1} max={5} value={subject.weight}
                  onChange={(v) => updateSubject(i, 'weight', v)} />
        </div>
      ))}

      <Button variant="outline" onClick={addSubject}>+ Ajouter une matiere</Button>
      <Button onClick={() => saveSubjects(subjects)}>Generer mon plan de revision</Button>
    </div>
  )
}
```

### 2. Widget "Aujourd'hui" - la touche proactive

Affiche en haut de la page d'accueil Sphera, visible des l'ouverture
de l'app, sans action requise de l'etudiant.

```typescript
// src/components/sphera/TodayWidget.tsx

const TodayWidget = () => {
  const { data: today } = useQuery({
    queryKey: ['revision-today'],
    queryFn: getTodayRevision,
  })

  if (!today) {
    return (
      <div className="p-4 rounded-xl border border-[#222] bg-[#111] mb-6">
        <p className="text-sm text-muted-foreground">
          Pas encore de plan de revision.
        </p>
        <a href="/sphera/subjects" className="text-sm text-[#22C55E]">
          Creer mon plan de revision →
        </a>
      </div>
    )
  }

  return (
    <div className="p-4 rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/5 mb-6">
      <p className="text-xs text-[#22C55E] font-medium uppercase tracking-wider mb-2">
        ✨ Sphera te propose aujourd'hui
      </p>
      {today.tasks.map(task => (
        <div key={task._id} className="flex items-center justify-between py-2">
          <div className="flex items-center gap-2">
            <Checkbox checked={task.isDone} onChange={() => completeTask(task._id)} />
            <span className={task.isDone ? 'line-through text-muted-foreground' : ''}>
              {task.label}
            </span>
          </div>
          {task.source && (
            <Button size="sm" variant="outline"
                    onClick={() => navigate(`/sphera/sources/${task.source}?generate=${task.suggestedArtefactType}`)}>
              Y aller
            </Button>
          )}
        </div>
      ))}
    </div>
  )
}
```

### 3. Vue plan complet (calendrier)

```typescript
// src/pages/sphera/RevisionPlanView.tsx

const RevisionPlanView = () => {
  const { data: plan } = useQuery({ queryKey: ['revision-plan'], queryFn: getActivePlan })

  return (
    <div>
      <h1>Ton plan de revision</h1>
      <p className="text-sm text-muted-foreground">
        Du {formatDate(plan?.startDate)} au {formatDate(plan?.endDate)}
      </p>

      <div className="space-y-3 mt-6">
        {plan?.days.map(day => (
          <DayCard key={day.date} day={day} isToday={isToday(day.date)} />
        ))}
      </div>
    </div>
  )
}
```

---

## Ordre d'implementation

```
1. Modele Subject + endpoints CRUD (1h)
2. Ajout du champ subject a Source (reference optionnelle) (15 min)
3. Modele RevisionPlan (30 min)
4. Algorithme buildRevisionSchedule (1-2h, iterer sur la logique
   de repartition)
5. Endpoints generate / today / complete-task (1-2h)
6. Frontend - SubjectsSetup (1-2h)
7. Frontend - TodayWidget sur la home Sphera (1-2h)
8. Frontend - vue calendrier complet (2h)
9. Tests avec un vrai semestre simule (plusieurs matieres, dates
   d'examen variees) (1h)
```

---

## Points d'attention

1. **Ne pas sur-promettre l'intelligence du plan en V1** - l'algorithme
   de repartition est volontairement simple (proximite d'examen x
   poids declare). Ce n'est pas un systeme d'IA complexe qui apprend
   du comportement de l'etudiant - c'est une planification basee sur
   ce qu'il declare. Communiquer ca honnetement a l'utilisateur
   plutot que de laisser croire a une intelligence qui n'existe pas
   encore.

2. **Le plan ne doit jamais etre une contrainte** - l'etudiant garde
   totalement la liberte de generer librement depuis n'importe quelle
   source, meme hors plan. Le widget "Aujourd'hui" est une suggestion
   visible, jamais un blocage ou une notification intrusive.

3. **Lien avec le quota deja existant** - une generation declenchee
   depuis le plan de revision consomme le meme quota que toute autre
   generation (voir SPHERA_REFACTOR_ARTEFACTS.md, systeme de quota
   differencie). Pas de quota separe a creer pour cette feature.

4. **Evolution naturelle vers l'Agent Sphera (vision long terme)** -
   ce planificateur declaratif est une premiere etape coherente vers
   la vision Agent documentee dans VISION_2027_PLUS.md. Une fois que
   des mois de donnees d'usage reelles existeront (quels jours les
   etudiants completent vraiment leurs taches, quels formats ils
   utilisent le plus), l'algorithme simple pourra evoluer vers une
   vraie detection de lacunes et un ajustement dynamique - mais cette
   V1 n'en a pas besoin pour exister et avoir de la valeur.

5. **Positionnement marketing** - c'est l'argument de differenciation
   principal face a NotebookLM a mettre en avant : "NotebookLM te
   resume un document. Sphera organise ta revision pour tout ton
   semestre." Phrase a tester aupres des premiers utilisateurs pour
   voir si elle resonne reellement.
