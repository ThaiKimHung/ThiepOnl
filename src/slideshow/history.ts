export class History<T> {
 private past:T[]=[]; private future:T[]=[];
 constructor(private current:T, private limit=100) {}
 get value(){return this.current}
 push(value:T){this.past.push(this.current);if(this.past.length>this.limit)this.past.shift();this.current=value;this.future=[];return value}
 undo(){if(this.past.length){this.future.push(this.current);this.current=this.past.pop()!}return this.current}
 redo(){if(this.future.length){this.past.push(this.current);this.current=this.future.pop()!}return this.current}
}
