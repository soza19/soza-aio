(function(){
  var root=document.documentElement;
  try{var s=localStorage.getItem('soza-theme');if(s)root.setAttribute('data-theme',s);}catch(e){}
  var b=document.getElementById('theme');
  if(b)b.addEventListener('click',function(){
    var dark=root.getAttribute('data-theme')==='dark'||(!root.getAttribute('data-theme')&&matchMedia('(prefers-color-scheme: dark)').matches);
    var n=dark?'light':'dark';root.setAttribute('data-theme',n);
    try{localStorage.setItem('soza-theme',n);}catch(e){}
  });
})();
