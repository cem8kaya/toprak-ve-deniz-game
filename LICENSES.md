# Üçüncü taraf kaynaklar / Third-party sources

| Kaynak | Yazar | Lisans | Modül | Kullanım / Use |
|---|---|---|---|---|
| [three.js r180](https://threejs.org) | three.js authors | MIT | - | 3B motoru / 3D engine |
| [Hash without Sine](https://www.shadertoy.com/view/4djSRW) | Dave Hoskins | MIT | shared/env | Shader gürültüsü / Shader noise |
| [Better Fog](https://iquilezles.org/articles/fog/) | Inigo Quilez | teknik / technique | shared/env | Mesafe ve yükseklik sisi / Distance and height fog |
| [2D Clouds](https://www.shadertoy.com/view/4tdSWr) | drift | CC BY-NC-SA 3.0 | assets/sky | Bulut biçimi (uyarlandı) / Cloud shapes (adapted) |
| [glsl-atmosphere](https://github.com/wwwtyro/glsl-atmosphere) | Rye Terrell (wwwtyro) | The Unlicense | assets/sky | Atmosfer saçılımı (JS tablosuna uyarlandı) / Atmospheric scattering (adapted to a JS table) |
| [Hash without Sine](https://www.shadertoy.com/view/4djSRW) | Dave Hoskins | MIT | assets/sky | Yıldız serpme ve bantlanma önleyici gren / Star scatter and anti-banding dither |
| [Seascape](https://www.shadertoy.com/view/Ms2SD1) | Alexander Alekseev (TDM) | CC BY-NC-SA 3.0 | assets/sea | Deniz dalgalarının oktavları (uyarlandı) / Sea wave octaves (adapted) |
| [three.js Reflector / Water](https://github.com/mrdoob/three.js) | three.js authors | MIT | assets/sea | Sudaki düzlemsel yansıma / Planar water reflection |
| [Real-time Realistic Ocean Lighting](https://inria.hal.science/inria-00443630) | E. Bruneton, F. Neyret, N. Holzschuch | teknik / technique | assets/sea | Pürüzlü su yüzeyi için ortalama Fresnel (teknik) / Mean Fresnel for rough water (technique) |
| [WebGL Water](https://github.com/evanw/webgl-water) | Evan Wallace | MIT | assets/sea | Kostik ve kırılma düzeni (teknik) / Caustics and refraction layout (technique) |
| [Texture repetition / variation](https://iquilezles.org/articles/texturerepetition/) | Inigo Quilez | teknik (kod kopyalanmadı) / technique only | assets/terrain | Zemin dokusunda tekrarı kıran örnekleme fikri / Idea behind the non-repeating ground sampling |
| [Terra terrain shader](https://github.com/spacejack/terra) | Mike Linkovich (spacejack) | MIT (dosya başlığı / file header) | assets/terrain | Kum-çim sınırını gürültüyle dağıtma / Noise-perturbed sand to grass transition |
| [Hash without Sine](https://www.shadertoy.com/view/4djSRW) | Dave Hoskins | MIT | assets/terrain | Papatya, çakıl, kar parıltısı ve yağmur halkalarının dağılımı / Scatter of daisies, pebbles, snow glints and rain rings |
| [Terra: grass shader](https://github.com/spacejack/terra) | Mike Linkovich (spacejack) | MIT (grass.vert/frag dosya başlığı) | assets/flora | Çim: kameraya bağlı kayan yama, yükseklik dokusundan okuma, sap kıvrımı ve rüzgâr / Grass: camera-following patch, height-map lookup, blade curve and wind |
| [Hash without Sine](https://www.shadertoy.com/view/4djSRW) | Dave Hoskins | MIT | assets/flora | Çim ve kaya dokusunda rastgelelik / Randomness in grass and rock shading |
| [Anti-aliased Alpha Test (mip alpha scale)](https://bgolus.medium.com/anti-aliased-alpha-test-the-esoteric-alpha-to-coverage-8b177335ae4f) | Ben Golus | teknik / technique only | assets/crops | Yaprak kenarları / Leaf edges |
| [Interleaved gradient noise](http://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare) | Jorge Jimenez | teknik / technique only | assets/crops | Görüşü kapatan taçların seyreltilmesi / Fading canopies that block the view |
| [Hash without Sine](https://www.shadertoy.com/view/4djSRW) | Dave Hoskins | MIT | assets/buildings | Taş, sıva ve ahşap yüzey gürültüsü / Stone, plaster and wood surface noise |
| [Bump Mapping Unparametrized Surfaces on the GPU](https://mmikk.github.io/papers3d/mm_sfgrad_bump.pdf) | Morten S. Mikkelsen | teknik / technique | assets/buildings | Yapı yüzeylerinde kabartma (teknik) / Surface relief on buildings (technique) |
| [Hash without Sine](https://www.shadertoy.com/view/4djSRW) | Dave Hoskins | MIT | assets/weather | Yağmur, sis, duman ve parçacık gürültüsü / Noise for rain, mist, smoke and particles |
| [Better Fog (teknik / technique)](https://iquilezles.org/articles/fog/) | Inigo Quilez | teknik / technique | assets/weather | Parçacıkların sise karışması / Blending particles into the fog |
| [Volumetric Light Scattering as a Post-Process (teknik / technique)](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process) | Kenny Mitchell, GPU Gems 3 | teknik / technique | assets/post | Güneş huzmeleri / Sun shafts |
| [Next Generation Post Processing in Call of Duty: AW (teknik / technique)](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/) | Jorge Jimenez | teknik / technique | assets/post | Işık taşması (bloom) zinciri ve titreme deseni / Bloom chain and dither pattern |
| [Hash without Sine](https://www.shadertoy.com/view/4djSRW) | Dave Hoskins | MIT | assets/post | Kırağı deseni / Frost pattern |
| [Cosine palette (iridescence)](https://iquilezles.org/articles/palettes/) | Inigo Quilez | teknik / technique | assets/fishing | Balık pullarındaki yanardöner renk / Iridescent tint on fish scales |
| [Kajiya-Kay anisotropic highlight](https://doi.org/10.1145/74334.74361) | J. Kajiya, T. Kay (1989) | teknik / technique | assets/fishing | Misinanın güneşte parlaması / Sun glint along the fishing line |

CC BY-NC-SA kaynaklardan uyarlanan modüller aynı lisansla paylaşılır ve ticari kullanılamaz.
Modules adapted from CC BY-NC-SA sources are shared under the same license and may not be used commercially.
